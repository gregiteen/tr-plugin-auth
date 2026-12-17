import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {saveSecrets,loadSecrets} from '../src/secrets-gateway.mjs';
import {createSsssEventSigner} from '../src/ssss-event-signer.mjs';
import * as events from '@gregiteen/ssss-cli/events';
it('refuses unsupported installed SSSS runtime before opening Auth',async()=>{
 if(events.externalEventSigningVersion!==1) await expect(createSsssEventSigner()).rejects.toThrow('lacks external signing support');
 else await expect(createSsssEventSigner()).rejects.toThrow('Invalid Auth event signing policy');
});

const pin=key=>'sha256:'+crypto.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
it.skipIf(events.externalEventSigningVersion!==1)('external signer commits independently signed audit before returning signature',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'auth-pq-signer-'));const key=crypto.generateKeyPairSync('ml-dsa-87'),audit=crypto.generateKeyPairSync('ml-dsa-87');
 vi.stubEnv('TR_SECRETS_BRAIN',root);vi.stubEnv('TR_SECRETS_PASSWORD','disposable-test-only');
 const secrets={event:key.privateKey.export({type:'pkcs8',format:'pem'}),audit:audit.privateKey.export({type:'pkcs8',format:'pem'})};
 let anchor=null, refuse=false;
 const witness={read:async()=>structuredClone(anchor),advance:async({previous,next})=>{if(refuse||JSON.stringify(previous)!==JSON.stringify(anchor))return false;anchor=structuredClone(next);return true;}};
 const policy={witness,keyRef:'event',publicKeyPin:pin(key.publicKey),auditKeyRef:'audit',auditKeyPin:pin(audit.publicKey),workspaces:['demo'],authorize:async()=>true};
 const event=(id,workspace='demo')=>events.createCanonicalEvent({workspace_id:workspace,action:'event',subject:'test',principal:{id:'fixture',kind:'service'},operation_id:id,idempotency_key:id});
 try {
  await saveSecrets(root,secrets);
  const signer=await createSsssEventSigner(policy);expect(Object.keys(signer).sort()).toEqual(['keyId','publicKey','signBytes']);
  const store=new events.MemoryEventStore({signing:signer,requirePostQuantum:true});
  await store.append(event('ok'));
  const log=new events.JsonlEventStore(path.join(root,'logs','ssss-signing-audit'));
  const report=await log.verify({workspaceId:'auth-signing-audit',requirePostQuantum:true,resolveKey:()=>audit.publicKey});expect(report.signatures_verified).toBe(1);expect(anchor).toEqual(report.checkpoint);
  expect((await store.verify({workspaceId:'demo',requirePostQuantum:true,resolveKey:()=>key.publicKey})).signatures_verified).toBe(1);
  await expect(store.append(event('scope','other'))).rejects.toThrow('denied');
  const denied=await createSsssEventSigner({...policy,authorize:async()=>false});
  await expect(new events.MemoryEventStore({signing:denied,requirePostQuantum:true}).append(event('denied'))).rejects.toThrow('denied');
  await expect(createSsssEventSigner({...policy,auditKeyRef:'event'})).rejects.toThrow('Invalid');
  const missingAudit=await loadSecrets(root);delete missingAudit.audit;await saveSecrets(root,missingAudit);
  await expect(store.append(event('missing-audit'))).rejects.toThrow('audit unavailable');
  expect(await store.size()).toBe(1);
  await saveSecrets(root,{...await loadSecrets(root),...secrets});
  const second=await createSsssEventSigner(policy);
  const other=new events.MemoryEventStore({signing:second,requirePostQuantum:true});
  await Promise.all([store.append(event('concurrent-a')),other.append(event('concurrent-b'))]);
  expect(anchor.seq).toBe(3);
  const auditFile=path.join(root,'logs','ssss-signing-audit','auth-signing-audit.jsonl');
  const complete=fs.readFileSync(auditFile);
  fs.writeFileSync(auditFile,complete.toString().split('\n')[0]+'\n');
  await expect(store.append(event('rollback'))).rejects.toThrow('audit unavailable');
  fs.writeFileSync(auditFile,complete);
  refuse=true;await expect(store.append(event('witness-failed'))).rejects.toThrow('audit unavailable');
  refuse=false;await expect(store.append(event('unanchored-suffix'))).rejects.toThrow('audit unavailable');
  expect(anchor.seq).toBe(3);
  fs.writeFileSync(auditFile,complete); // fixture-only repair; real reconciliation needs owner review
  fs.appendFileSync(path.join(root,'logs','ssss-signing-audit','auth-signing-audit.jsonl'),'broken\n');
  await expect(store.append(event('tampered-audit'))).rejects.toThrow('audit unavailable');
  expect(await store.size()).toBe(2);
 }finally{vi.unstubAllEnvs();fs.rmSync(root,{recursive:true,force:true});}
});
