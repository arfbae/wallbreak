import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  local: new Map<string, unknown>(),
  session: vi.fn(),
  rows: vi.fn(),
  lookup: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
  upsert: vi.fn(),
  signed: vi.fn(),
}));

vi.mock("idb-keyval", () => ({
  get: async (key: string) => mocks.local.get(key),
  set: async (key: string, value: unknown) => {
    mocks.local.set(key, value);
  },
  del: async (key: string) => {
    mocks.local.delete(key);
  },
  keys: async () => [...mocks.local.keys()],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: mocks.session },
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        is: () => query,
        order: mocks.rows,
        maybeSingle: mocks.lookup,
        then: (resolve: (value: unknown) => unknown) =>
          Promise.resolve(mocks.update()).then(resolve),
        update: () => query,
        upsert: mocks.upsert,
      };
      return query;
    },
    storage: {
      from: () => ({
        remove: mocks.remove,
        upload: mocks.upload,
        download: mocks.download,
        createSignedUrl: mocks.signed,
      }),
    },
  },
}));

import { createShareLink, deleteLibraryItem, listLibrary, type LibraryItem } from "../library";

const item: LibraryItem = {
  id: "test-item",
  kind: "mockup",
  name: "Test mural",
  dataUrl: "data:image/png;base64,AA==",
  createdAt: 1,
  updatedAt: 1,
  storagePath: "test-user/test-item.png",
  remote: true,
};
const key = "mural.lib.test-item";
const cloudRow = {
  id: item.id,
  kind: item.kind,
  name: item.name,
  storage_path: item.storagePath,
  created_at: new Date(1).toISOString(),
  updated_at: new Date(1).toISOString(),
  deleted_at: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.local.clear();
  mocks.local.set(key, { ...item });
  mocks.session.mockResolvedValue({ data: { session: { user: { id: "test-user" } } } });
  mocks.lookup.mockResolvedValue({ data: { storage_path: item.storagePath }, error: null });
  mocks.rows.mockResolvedValue({ data: [cloudRow], error: null });
  mocks.update.mockReturnValue({ error: null });
  mocks.remove.mockResolvedValue({ error: null });
});

describe("shared-image deletion", () => {
  it("removes the file and completes online deletion", async () => {
    expect(await deleteLibraryItem(item.id)).toEqual({ pendingCloudDeletion: false });
    expect(mocks.remove).toHaveBeenCalledWith([item.storagePath]);
    expect(mocks.local.get(key)).toMatchObject({ dirty: false, deletedAt: expect.any(Number) });
  });

  it("keeps offline deletion pending and revokes the file on the next signed-in sync", async () => {
    mocks.session.mockResolvedValueOnce({ data: { session: null } });
    expect(await deleteLibraryItem(item.id)).toEqual({ pendingCloudDeletion: true });
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(await listLibrary()).toEqual([]);
    expect(mocks.remove).toHaveBeenCalledWith([item.storagePath]);
    expect(mocks.local.get(key)).toMatchObject({ dirty: false });
  });

  it("retries a failed file removal even when cloud timestamps match the tombstone", async () => {
    mocks.remove.mockResolvedValueOnce({ error: new Error("storage unavailable") });
    expect(await deleteLibraryItem(item.id)).toEqual({ pendingCloudDeletion: true });
    const deleted = mocks.local.get(key) as LibraryItem;
    mocks.rows.mockResolvedValue({
      data: [
        {
          ...cloudRow,
          updated_at: new Date(deleted.updatedAt).toISOString(),
          deleted_at: new Date(deleted.deletedAt!).toISOString(),
        },
      ],
      error: null,
    });
    expect(await listLibrary()).toEqual([]);
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    expect(mocks.local.get(key)).toMatchObject({ dirty: false });
  });

  it("cleans up old cloud tombstones without downloading or reuploading deleted images", async () => {
    mocks.local.clear();
    mocks.rows.mockResolvedValue({
      data: [{ ...cloudRow, deleted_at: new Date(2).toISOString() }],
      error: null,
    });
    expect(await listLibrary()).toEqual([]);
    expect(mocks.remove).toHaveBeenCalledWith([item.storagePath]);
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.local.get(key)).toMatchObject({ deletedAt: 2, dirty: false });
  });

  it("does not upload a local-only deleted image during sync", async () => {
    mocks.local.set(key, {
      ...item,
      storagePath: undefined,
      remote: false,
      deletedAt: 2,
      updatedAt: 2,
    });
    mocks.rows.mockResolvedValue({ data: [], error: null });
    mocks.lookup.mockResolvedValue({ data: null, error: null });
    expect(await listLibrary()).toEqual([]);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("rejects sharing a stale item after local deletion", async () => {
    mocks.local.set(key, { ...item, deletedAt: 2 });
    await expect(createShareLink(item)).rejects.toThrow("Deleted items cannot be shared.");
    expect(mocks.signed).not.toHaveBeenCalled();
  });

  it("rejects sharing an item deleted in the cloud", async () => {
    mocks.lookup.mockResolvedValue({ data: null, error: null });
    await expect(createShareLink(item)).rejects.toThrow("no longer available");
    expect(mocks.signed).not.toHaveBeenCalled();
  });
});
