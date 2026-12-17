import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareServiceCredential,createServiceCredentialCustody} from '../src/service-credential-custody.mjs';
function fixture(){
 const now=1800000000000,clock=()=>now,plan={name:'Fixture service',secretRef:'FIXTURE_SERVICE',repo:'fixture',scopes:['fixture:read'],expiresAt:now+60000};
 const issuer={id:'fixture-issuer',scopes:['keys:write','fixture:read']};
 let issued,stored,mode='ok',approvalMode='ok',created=0;
 const keyStore={loadKeys:()=>[issuer],keyHasScope:(k,s)=>!k.revoked&&k.scopes.includes(s),issueKey:(name,opts)=>{created++;assert.equal(opts.pendingService,true);return issued={id:'fixture-id',name,scopes:opts.scopes,token:'synthetic-test-value',revoked:true}},revokeKey:id=>{assert.equal(id,issued.id);return issued={...issued,revoked:true}},activateStagedServiceKey:(id,value,issuerId)=>{assert.equal(issued.revoked,true);assert.equal(id,issued.id);assert.equal(value,issued.token);assert.equal(issuerId,issuer.id);issued={...issued,revoked:false};return {active:true}},findValidKeyByToken:value=>issued&&!issued.revoked&&value===issued.token?issued:null};
 const secretStore={read:async()=>stored===undefined?{found:false}:{found:true,value:mode==='bad-readback'?'wrong':stored},create:async(ref,value,opts)=>{assert.equal(ref,plan.secretRef);assert.equal(opts.createOnly,true);assert.deepEqual(opts.repos,[plan.repo]);if(mode==='write-failed')throw Error('fixture write failure');stored=value}};
 const custody=createServiceCredentialCustody({keyStore,secretStore,clock,verifyApproval:async({digest})=>({verified:true,operatorApproved:approvalMode==='ok',digest:approvalMode==='wrong-digest'?'wrong':digest,issuerId:issuer.id,expiresAt:now+1000})});
 return {plan,clock,custody,issuer,setMode:v=>mode=v,approval:v=>approvalMode=v,seed:v=>stored=v,issued:()=>issued,created:()=>created,stored:()=>stored};
}
test('verified exact approval produces a redacted receipt and create-only custody',async()=>{
 const f=fixture(),r=await f.custody.provision(f.plan,{});
 assert.equal(r.ok,true);assert.equal(r.id,'fixture-id');assert.equal(r.secretRef,'FIXTURE_SERVICE');assert.equal(f.created(),1);assert.equal(f.issued().revoked,false);assert.equal(Object.hasOwn(r,'token'),false);assert.equal(Object.hasOwn(r,'value'),false);
 await assert.rejects(f.custody.provision(f.plan,{}),{code:'service_credential_reference_unavailable'});assert.equal(f.created(),1);
});
test('rejects unapproved, scope-expanded, wildcard, administrative and stale plans',async()=>{
 const f=fixture();f.approval('wrong-digest');await assert.rejects(f.custody.provision(f.plan,{}),{code:'service_credential_approval_required'});
 f.approval('ok');await assert.rejects(f.custody.provision({...f.plan,scopes:['other:read']},{}),{code:'service_credential_scope_denied'});
 for(const scopes of [['*'],['fixture:*'],['keys:write'],['config:write'],['fixture:read','fixture:read']])assert.throws(()=>prepareServiceCredential({...f.plan,scopes},{clock:f.clock}),{code:'invalid_service_credential_plan'});
 assert.throws(()=>prepareServiceCredential({...f.plan,expiresAt:f.clock()},{clock:f.clock}),{code:'invalid_service_credential_plan'});assert.equal(f.created(),0);
});
test('write and readback failures revoke issued key, never replace destination or leak error',async()=>{
 for(const mode of ['write-failed','bad-readback']){const f=fixture();f.setMode(mode);await assert.rejects(f.custody.provision(f.plan,{}),{code:'service_credential_provision_failed'});assert.equal(f.issued().revoked,true);}
 const f=fixture();f.seed('existing-fixture');await assert.rejects(f.custody.provision(f.plan,{}),{code:'service_credential_reference_unavailable'});assert.equal(f.stored(),'existing-fixture');assert.equal(f.created(),0);
});
