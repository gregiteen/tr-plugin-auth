# Offline Auth origin verification

From the Auth checkout root, run:

```sh
sh docs/projects/in-progress/AUTH_PASSWORD_MIGRATION/evidence/rehearse.sh
```

The script clears the inherited shell environment, disables Keychain and host credential carriers, and uses synthetic test stores and mocked Google OAuth. The previous baseline was 31 tests passing. The focused suite now passes all 35 tests across three files. This run verifies the local Auth input guard and uses no browser or service account.

![Terminal capture showing 21 Auth connection, 9 mocked OAuth and 5 synthetic rekey tests passing](origin-fixtures.png)

The image shows the final summary lines from the actual offline run.
