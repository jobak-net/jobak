import assert from "node:assert/strict";
import { test } from "node:test";

import { GetCurrentUserUseCase } from "@/backend/modules/auth/application/use-cases/get-current-user.use-case";
import { ResolveUserUseCase } from "@/backend/modules/auth/application/use-cases/resolve-user.use-case";
import type { ExternalIdentity } from "@/backend/modules/auth/domain/entities/identity.entity";
import type { User } from "@/backend/modules/auth/domain/entities/user.entity";
import type { IdentityProvider } from "@/backend/modules/auth/domain/ports/identity-provider.port";
import type { UserRepository } from "@/backend/modules/auth/domain/ports/user.repository";

const CREATED = new Date("2026-01-01T00:00:00Z");

function row(externalId: string, id = "u-1"): User {
    return { id, externalId, email: "omar@example.com", fullName: "Omar Khaled", createdAt: CREATED, updatedAt: CREATED };
}

function fakes(options: { rows?: User[]; identity?: ExternalIdentity | null; current?: string | null } = {}) {
    const calls = { loadIdentity: 0, upsert: [] as ExternalIdentity[], currentExternalId: 0 };
    const rows = new Map((options.rows ?? []).map((r) => [r.externalId, r]));
    const identity: IdentityProvider = {
        kind: "clerk",
        async currentExternalId() {
            calls.currentExternalId++;
            return options.current ?? null;
        },
        async loadIdentity() {
            calls.loadIdentity++;
            return options.identity ?? null;
        },
    };
    const users: UserRepository = {
        async findByExternalId(externalId) {
            return rows.get(externalId) ?? null;
        },
        async upsert(profile) {
            calls.upsert.push(profile);
            const created = row(profile.externalId, "u-new");
            rows.set(profile.externalId, created);
            return created;
        },
        async deleteByExternalId() {},
    };
    return { identity, users, calls };
}

test("an existing user is returned without asking the provider", async () => {
    const { identity, users, calls } = fakes({ rows: [row("user_123")] });
    const user = await new ResolveUserUseCase(identity, users).execute("user_123");

    assert.deepEqual(user, { id: "u-1", email: "omar@example.com", fullName: "Omar Khaled", createdAt: CREATED });
    assert.equal(calls.loadIdentity, 0);
});

test("first sight creates the row from the provider's identity", async () => {
    const profile = { externalId: "user_new", email: "new@example.com", fullName: "New Person" };
    const { identity, users, calls } = fakes({ identity: profile });
    const user = await new ResolveUserUseCase(identity, users).execute("user_new");

    assert.equal(user?.id, "u-new");
    assert.deepEqual(calls.upsert, [profile]);
});

test("an id the provider no longer knows is null and creates nothing", async () => {
    const { identity, users, calls } = fakes({ identity: null });
    const user = await new ResolveUserUseCase(identity, users).execute("user_deleted");

    assert.equal(user, null);
    assert.deepEqual(calls.upsert, []);
});

test("getCurrentUser is null when nobody is signed in", async () => {
    const { identity, users } = fakes({ current: null });
    let resolved = 0;
    const resolveUser = new ResolveUserUseCase(identity, users);
    resolveUser.execute = async () => {
        resolved++;
        return null;
    };

    assert.equal(await new GetCurrentUserUseCase(identity, resolveUser).execute(), null);
    assert.equal(resolved, 0);
});

test("getCurrentUser resolves the signed-in id", async () => {
    const { identity, users } = fakes({ current: "user_123", rows: [row("user_123")] });
    const user = await new GetCurrentUserUseCase(identity, new ResolveUserUseCase(identity, users)).execute();

    assert.equal(user?.id, "u-1");
});
