import {describe,it,expect} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createKeyStore} from '../src/access-keys.mjs';
import {getSecret,setSecret} from '../src/secrets-store.mjs';
import {createNativeServiceCredentialCustody} from '../src/service-credential-custody.mjs';
describe('native isolated service custody',()=>{
 it('keeps pending keys unusable and prevents reactivation after revocation',async()=>{
  const brainDir=await mkdtemp(path.join(tmpdir(),'auth-custody-stage-'));
  try{
   const keys=createKeyStore({brainDir});
   const issuer=keys.issueKey('fixture issuer',{scopes:['keys:write','fixture:read']});
   const staged=keys.issueKey('fixture staged',{scopes:['fixture:read'],issuer,expires_at:new Date(Date.now()+60000).toISOString(),pendingService:true});
   expect(keys.findValidKeyByToken(staged.token)).toBeNull();
   expect(keys.keyHasScope(staged,'fixture:read')).toBe(false);
   expect(keys.recordKeyUsage(staged.token)).toBe(false);
   keys.revokeKey(staged.id);
   expect(()=>keys.activateStagedServiceKey(staged.id,staged.token,issuer.id)).toThrow(/activation denied/);
  }finally{await rm(brainDir,{recursive:true,force:true})}
 });
 it('uses isolated native encrypted storage and activates only after verified readback',async()=>{
  const brainDir=await mkdtemp(path.join(tmpdir(),'auth-custody-native-'));
  const prev=process.env.TR_SECRETS_PASSWORD;
  process.env.TR_SECRETS_PASSWORD='fixture-only-native-custody-password';
  try{
   const keys=createKeyStore({brainDir});
   const issuer=keys.issueKey('fixture issuer',{scopes:['keys:write','fixture:read']});
   await setSecret(brainDir,'FIXTURE_EXISTING','fixture-only-initial-value',{createOnly:true});
   const custody=await createNativeServiceCredentialCustody({brainDir,verifyApproval:async({digest})=>({verified:true,operatorApproved:true,digest,issuerId:issuer.id,expiresAt:Date.now()+30000})});
   const plan={name:'fixture service',secretRef:'FIXTURE_SERVICE',repo:'fixture',scopes:['fixture:read'],expiresAt:Date.now()+60000};
   const receipt=await custody.provision(plan,{});
   const saved=await getSecret(brainDir,plan.secretRef,{requireReady:true});
   expect(receipt.ok).toBe(true);
   expect(Object.hasOwn(receipt,'token')).toBe(false);
   expect(Object.hasOwn(receipt,'value')).toBe(false);
   expect(keys.findValidKeyByToken(saved.value)?.id).toBe(receipt.id);
   expect(keys.findValidKeyByToken(saved.value)?.scopes).toEqual(['fixture:read']);
   expect(keys.findValidKeyByToken(saved.value)?.service_provisioning).toBeUndefined();
   await expect(custody.provision(plan,{})).rejects.toMatchObject({code:'service_credential_reference_unavailable'});
  }finally{
   if(prev===undefined)delete process.env.TR_SECRETS_PASSWORD;else process.env.TR_SECRETS_PASSWORD=prev;
   await rm(brainDir,{recursive:true,force:true});
  }
 },20000);
});
