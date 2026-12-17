import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,verify} from 'node:crypto';
import {createPhoneApprovalSigner} from '../src/phone-approval-signer.mjs';
import {secretMatchesTarget} from '../src/secrets-env-export.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ml-dsa-87');
const pem=privateKey.export({type:'pkcs8',format:'pem'});
const publicKeyPin=createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
const now=100000;
const options={keyRef:'PHONE_APPROVAL_FIXTURE_PRIVATE_KEY',publicKeyPin,projectId:'fixture-project',workspace:'global',clock:()=>now,readKey:async()=>pem,authorize:async()=>true};
const approval={requestId:'fixture-request-0001',digest:'a'.repeat(64),principal:'owner',workspace:'global',agent:'assistant',consentVerified:true,issuedAt:now,expiresAt:now+10000};
const actor={id:'owner',scopes:['phone:approve'],expiresAt:now+20000};
test('Auth signs exact Phone approval with pinned ML-DSA-87',async()=>{
 const signer=await createPhoneApprovalSigner(options);
 const sig=await signer.signApproval(approval,{actor});
 assert.equal(signer.publicKey.asymmetricKeyType,'ml-dsa-87');
 assert.equal(verify(null,Buffer.from(JSON.stringify(approval)),signer.publicKey,Buffer.from(sig,'base64')),true);
 assert.equal(verify(null,Buffer.from(JSON.stringify({...approval,digest:'b'.repeat(64)})),signer.publicKey,Buffer.from(sig,'base64')),false);
 assert.deepEqual(Object.keys(signer),['publicKey','signApproval']);
});
test('Auth refuses changed scope, unverified consent, expired or unauthorized approval',async()=>{
 let reads=0;const signer=await createPhoneApprovalSigner({...options,readKey:async()=>{reads++;return pem}});
 for(const input of [{...approval,workspace:'other'},{...approval,consentVerified:false},{...approval,expiresAt:now},{...approval,extra:'bytes'}])await assert.rejects(signer.signApproval(input,{actor}),/denied/);
 for(const wrong of [{...actor,id:'other'},{...actor,scopes:['*']},{...actor,expiresAt:now}])await assert.rejects(signer.signApproval(approval,{actor:wrong}),/denied/);
 assert.equal(reads,1);
 const denied=await createPhoneApprovalSigner({...options,authorize:async()=>false});
 await assert.rejects(denied.signApproval(approval,{actor}),/denied/);
});
test('Auth denies missing, rotated or non-PQ keys and excludes private keys from projection',async()=>{
 await assert.rejects(createPhoneApprovalSigner({...options,publicKeyPin:'f'.repeat(64)}),/denied/);
 let reads=0;const signer=await createPhoneApprovalSigner({...options,readKey:async()=>++reads===1?pem:null});
 await assert.rejects(signer.signApproval(approval,{actor}),/denied/);
 const classical=generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'});
 await assert.rejects(createPhoneApprovalSigner({...options,readKey:async()=>classical}),/denied/);
 assert.equal(secretMatchesTarget({key:options.keyRef},{keys:[options.keyRef],includeGlobal:true}),false);
});
