import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { secretsPassword, readTrEnvFilePassword, readTrLaunchAgentPassword } from '../src/secrets-store.mjs';
import { xmlLaunchAgentPassword } from '../src/secrets-gateway.mjs';
import { readKeychainPassword } from '../src/secrets-keychain.mjs';

const noFile = () => null;

describe('private launchd carrier for noninteractive agents',()=>{
  it('reads only an existing private owned regular file and never puts the value in argv',()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'auth-launch-carrier-'));
    const file=path.join(dir,'brain.plist');fs.writeFileSync(file,'fixture',{mode:0o600});
    const exec=vi.fn(()=>({status:0,stdout:'private-fixture\n'}));
    const options={platform:'darwin',exec},env={TR_SECRETS_LAUNCH_AGENT:file};
    try{
      expect(readTrLaunchAgentPassword(env,options)).toBe('private-fixture');
      expect(JSON.stringify(exec.mock.calls)).not.toContain('private-fixture');
      fs.chmodSync(file,0o644);expect(readTrLaunchAgentPassword(env,options)).toBeNull();fs.chmodSync(file,0o600);
      fs.chmodSync(dir,0o777);expect(readTrLaunchAgentPassword(env,options)).toBeNull();fs.chmodSync(dir,0o700);
      const link=path.join(dir,'link');fs.symlinkSync(file,link);expect(readTrLaunchAgentPassword({TR_SECRETS_LAUNCH_AGENT:link},options)).toBeNull();
      expect(readTrLaunchAgentPassword({...env,TR_SECRETS_NO_HOST_CARRIER:'1'},options)).toBeNull();
      expect(readTrLaunchAgentPassword(env,{...options,platform:'linux'})).toBeNull();
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  it('reads an XML carrier in process, so a loaded machine that cannot start a helper still unlocks',()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'auth-launch-carrier-'));
    const file=path.join(dir,'brain.plist');
    const plist=value=>`<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>\n<key>Label</key><string>com.totalrecall.brain</string>\n<key>EnvironmentVariables</key>\n<dict>\n<key>PATH</key><string>/usr/bin</string>${value}\n</dict>\n<key>TR_SECRETS_PASSWORD</key><string>outside-the-dict</string>\n</dict></plist>\n`;
    fs.writeFileSync(file,plist('\n<key>TR_SECRETS_PASSWORD</key>\n<string>a&amp;b&lt;c&#33;</string>'),{mode:0o600});
    const timedOut=vi.fn(()=>({status:null,signal:'SIGTERM',error:new Error('spawnSync plutil ETIMEDOUT')}));
    const env={TR_SECRETS_LAUNCH_AGENT:file};
    try{
      expect(readTrLaunchAgentPassword(env,{platform:'darwin',exec:timedOut})).toBe('a&b<c!');
      expect(timedOut).not.toHaveBeenCalled();
      expect(xmlLaunchAgentPassword(plist(''))).toBeNull();
      expect(xmlLaunchAgentPassword('bplist00 binary')).toBeNull();
      // A binary plist still goes through the helper; one that never answers is asked again, a real answer is final.
      fs.writeFileSync(file,'bplist00',{mode:0o600});
      const slowThenAnswer=vi.fn().mockReturnValueOnce({status:null,signal:'SIGTERM',error:new Error('ETIMEDOUT')}).mockReturnValue({status:0,stdout:'private-fixture\n'});
      expect(readTrLaunchAgentPassword(env,{platform:'darwin',exec:slowThenAnswer})).toBe('private-fixture');
      expect(slowThenAnswer).toHaveBeenCalledTimes(2);
      const noEntry=vi.fn(()=>({status:1,stdout:''}));
      expect(readTrLaunchAgentPassword(env,{platform:'darwin',exec:noEntry})).toBeNull();
      expect(noEntry).toHaveBeenCalledTimes(1);
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  it('asks the Keychain again when its helper never answered and treats a real answer as final',()=>{
    const slowThenAnswer=vi.fn().mockReturnValueOnce({status:null,signal:'SIGTERM',error:new Error('ETIMEDOUT')}).mockReturnValue({status:0,stdout:'from-keychain\n'});
    expect(readKeychainPassword({service:'fixture',account:'fixture',run:slowThenAnswer})).toBe('from-keychain');
    expect(slowThenAnswer).toHaveBeenCalledTimes(2);
    const missing=vi.fn(()=>({status:44,stdout:''}));
    expect(readKeychainPassword({service:'fixture',account:'fixture',run:missing})).toBeNull();
    expect(missing).toHaveBeenCalledTimes(1);
    const busyThenAnswer=vi.fn().mockReturnValueOnce({status:36,stdout:''}).mockReturnValue({status:0,stdout:'from-keychain\n'});
    expect(readKeychainPassword({service:'fixture',account:'fixture',run:busyThenAnswer})).toBe('from-keychain');
    expect(busyThenAnswer).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(slowThenAnswer.mock.calls)).not.toContain('from-keychain');
  });
  it('uses the launchd carrier only after existing carriers and propagates unlock absence',()=>{
    const readLaunchAgent=vi.fn(()=> 'private-fixture');
    expect(secretsPassword({env:{},readKeychain:noFile,readEnvFile:noFile,readLaunchAgent})).toBe('private-fixture');
    expect(secretsPassword({env:{TR_SECRETS_PASSWORD:'preferred'},readLaunchAgent})).toBe('preferred');
    expect(readLaunchAgent).toHaveBeenCalledTimes(1);
  });
});

// The store opens with the environment's password when there is one, and only
// falls back to the Keychain entry `secret rekey` maintains when there is not.
describe('secretsPassword', () => {
  it('prefers TR_SECRETS_PASSWORD, then TR_MASTER_PASSWORD, without touching the Keychain', () => {
    const readKeychain = vi.fn(() => 'from-keychain');
    expect(secretsPassword({ env: { TR_SECRETS_PASSWORD: 'a', TR_MASTER_PASSWORD: 'b' }, readKeychain, readEnvFile: noFile })).toBe('a');
    expect(secretsPassword({ env: { TR_MASTER_PASSWORD: 'b' }, readKeychain, readEnvFile: noFile })).toBe('b');
    expect(readKeychain).not.toHaveBeenCalled();
  });

  it('falls back to the Keychain when the environment has no password', () => {
    expect(secretsPassword({ env: {}, readKeychain: () => 'from-keychain', readEnvFile: noFile })).toBe('from-keychain');
  });

  it('returns null when neither has one', () => {
    expect(secretsPassword({ env: {}, readKeychain: () => null, readEnvFile: noFile })).toBeNull();
  });

  it('TR_SECRETS_NO_KEYCHAIN=1 disables the fallback', () => {
    const readKeychain = vi.fn(() => 'from-keychain');
    expect(secretsPassword({ env: { TR_SECRETS_NO_KEYCHAIN: '1' }, readKeychain, readEnvFile: noFile })).toBeNull();
    expect(readKeychain).not.toHaveBeenCalled();
  });
});

describe('secretsPassword env-file fallback', () => {
  it('uses the env file only when the environment and the Keychain have nothing', () => {
    const readEnvFile = vi.fn(() => 'from-file');
    expect(secretsPassword({ env: { TR_SECRETS_PASSWORD: 'a' }, readKeychain: () => 'k', readEnvFile })).toBe('a');
    expect(secretsPassword({ env: {}, readKeychain: () => 'k', readEnvFile })).toBe('k');
    expect(readEnvFile).not.toHaveBeenCalled();
    expect(secretsPassword({ env: {}, readKeychain: () => null, readEnvFile })).toBe('from-file');
  });

  it('still reads the env file when the Keychain fallback is disabled', () => {
    expect(secretsPassword({ env: { TR_SECRETS_NO_KEYCHAIN: '1' }, readKeychain: () => 'k', readEnvFile: () => 'from-file' })).toBe('from-file');
  });
});

describe('readTrEnvFilePassword', () => {
  const withFile = (content, mode) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-env-'));
    const file = path.join(dir, 'tr.env');
    fs.writeFileSync(file, content);
    fs.chmodSync(file, mode);
    return { file, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
  };

  it.each([
    ["export TR_SECRETS_PASSWORD='quoted value'\n", 'quoted value'],
    ['TR_SECRETS_PASSWORD="double"\n', 'double'],
    ['# comment\nOTHER=1\nTR_SECRETS_PASSWORD=plain\n', 'plain'],
  ])('parses %j', (content, expected) => {
    const { file, cleanup } = withFile(content, 0o600);
    try {
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBe(expected);
    } finally {
      cleanup();
    }
  });

  it('ignores a file other users can read', () => {
    const { file, cleanup } = withFile('TR_SECRETS_PASSWORD=leaky\n', 0o644);
    try {
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('ignores a symlink, even to a private file', () => {
    const { file, cleanup } = withFile('TR_SECRETS_PASSWORD=target\n', 0o600);
    const link = `${file}.link`;
    try {
      fs.symlinkSync(file, link);
      expect(readTrEnvFilePassword({ TR_ENV_FILE: link })).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('ignores a file in a directory others can write to', () => {
    const { file, cleanup } = withFile('TR_SECRETS_PASSWORD=swappable\n', 0o600);
    try {
      fs.chmodSync(path.dirname(file), 0o777);
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('returns null for a missing file or one without the key', () => {
    expect(readTrEnvFilePassword({ TR_ENV_FILE: path.join(os.tmpdir(), 'tr-env-does-not-exist') })).toBeNull();
    const { file, cleanup } = withFile('OTHER=1\n', 0o600);
    try {
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBeNull();
    } finally {
      cleanup();
    }
  });
});
