import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,verify} from 'node:crypto';
import {createSpeechApprovalSigner} from '../src/speech-approval-signer.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ml-dsa-87');
const pem=privateKey.export({type:'pkcs8',format:'pem'});
const publicKeyPin=createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
const now=100000;
const options={keyRef:'MEDIA_SPEECH_FIXTURE_PRIVATE_KEY',publicKeyPin,projectId:'fixture-project',app:'fixture',use:'speech',clock:()=>now,readKey:async()=>pem,authorize:async()=>true};
const approval={id:'fixture-approval',projectId:options.projectId,app:options.app,use:options.use,requestDigest:'a'.repeat(64),speechPolicyDigest:'b'.repeat(64),voiceId:'fixture-voice',issuedAt:now,expiresAt:now+10000,currency:'elevenlabs-credits',maxUnits:43};
const actor={scopes:['speech:cloud'],expiresAt:now+20000};
test('Auth signs exact speech approvals with pinned ML-DSA-87; never returns private key',async()=>{
 const signer=await createSpeechApprovalSigner(options);
 const sig=await signer.signApproval(approval,{actor});
 assert.equal(signer.publicKey.asymmetricKeyType,'ml-dsa-87');
 assert.equal(verify(null,Buffer.from(JSON.stringify(approval)),signer.publicKey,Buffer.from(sig,'base64')),true);
 assert.equal(verify(null,Buffer.from(JSON.stringify({...approval,maxUnits:44})),signer.publicKey,Buffer.from(sig,'base64')),false);
 assert.deepEqual(Object.keys(signer),['publicKey','signApproval']);
});
test('denies scope changes, unapproved actor, excessive expiry and missing owner authorization',async()=>{
 let reads=0;const signer=await createSpeechApprovalSigner({...options,readKey:async()=>{reads++;return pem}});
 for(const input of [{...approval,projectId:'another-project'},{...approval,expiresAt:now+130000},{...approval,other:'arbitrary'},{...approval,currency:'usd-micros'}])await assert.rejects(signer.signApproval(input,{actor}),/denied/);
 await assert.rejects(signer.signApproval(approval,{actor:{...actor,scopes:['*']}}),/denied/);
 assert.equal(reads,1);
 const denied=await createSpeechApprovalSigner({...options,authorize:async()=>false});
 await assert.rejects(denied.signApproval(approval,{actor}),/denied/);
});
test('missing or rotated key and aborted request fail closed',async()=>{
 await assert.rejects(createSpeechApprovalSigner({...options,publicKeyPin:'f'.repeat(64)}),/denied/);
 let reads=0;const signer=await createSpeechApprovalSigner({...options,readKey:async()=>++reads===1?pem:null});
 await assert.rejects(signer.signApproval(approval,{actor}),/denied/);
 const controller=new AbortController();controller.abort();
 await assert.rejects(signer.signApproval(approval,{actor,signal:controller.signal}));
});
