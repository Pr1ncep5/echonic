import { expect, it } from "vitest";

import { fakeFetch } from "@/tests/external";
import { modalFetch } from "./modal-fetch";

it("adds the API key and keeps the caller's headers", async () => {
  await modalFetch("https://modal.invalid/", "/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });

  const [url, init] = fakeFetch.mock.calls[0] ?? [];
  expect(url).toBe("https://modal.invalid/generate");
  expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
    "content-type": "application/json",
    "x-api-key": "test",
  });
});

it("reads a JSON answer as an object and anything else as a file", async () => {
  fakeFetch.mockResolvedValueOnce(Response.json({ detail: "No" }, { status: 422 }));

  expect(await modalFetch("https://modal.invalid", "/", {})).toMatchObject({
    data: { detail: "No" },
    status: 422,
  });
  expect(await modalFetch("https://modal.invalid", "/", {})).toMatchObject({
    data: expect.any(Blob),
    status: 200,
  });
});
