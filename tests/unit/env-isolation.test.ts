import { test } from "node:test";
import assert from "node:assert/strict";
import { assertSafeLocalTarget, RemoteTargetBlockedError, isLoopbackHost } from "../../src/lib/env/server";

test("env-isolation: loopback hosts are allowed", () => {
  assert.equal(isLoopbackHost("localhost"), true);
  assert.equal(isLoopbackHost("127.0.0.1"), true);
  assert.equal(isLoopbackHost("127.0.0.2"), true);
  assert.equal(isLoopbackHost("::1"), true);
  assert.equal(isLoopbackHost("supabase_db"), true);

  assert.doesNotThrow(() => {
    assertSafeLocalTarget("postgres://postgres:postgres@127.0.0.1:54322/postgres", "DATABASE_URL");
  });

  assert.doesNotThrow(() => {
    assertSafeLocalTarget("http://localhost:54321", "SUPABASE_URL");
  });
});

test("env-isolation: remote targets are strictly blocked before connection", () => {
  // Hosted Supabase
  assert.throws(
    () => {
      assertSafeLocalTarget("https://sjvuzmxwfkenyvxmazmp.supabase.co", "SUPABASE_URL");
    },
    (err: unknown) => err instanceof RemoteTargetBlockedError
  );

  // AWS endpoint
  assert.throws(
    () => {
      assertSafeLocalTarget("https://s3.ap-south-1.amazonaws.com/bucket", "BACKUP_S3_ENDPOINT");
    },
    (err: unknown) => err instanceof RemoteTargetBlockedError
  );

  // Cloudinary live API
  assert.throws(
    () => {
      assertSafeLocalTarget("https://api.cloudinary.com/v1_1/demo/image/upload", "MEDIA_UPLOAD");
    },
    (err: unknown) => err instanceof RemoteTargetBlockedError
  );

  // Public IP
  assert.throws(
    () => {
      assertSafeLocalTarget("postgres://user:pass@13.232.55.100:5432/vassgo", "DATABASE_URL");
    },
    (err: unknown) => err instanceof RemoteTargetBlockedError
  );
});
