export async function readIndex(
  fetcher: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>,
  endpoint: string,
  cap: number,
  timeout: number,
): Promise<unknown> {
  const controller = new AbortController();
  const { signal } = controller;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const cancel = () => {
    void reader?.cancel().catch(() => {});
  };
  const timer = setTimeout(() => controller.abort(), timeout);
  async function read() {
    const response = await fetcher(endpoint, {
      headers: { accept: "application/json" },
      redirect: "error",
      signal,
    });
    reader = response.body?.getReader();
    if (signal.aborted) {
      cancel();
      throw Error();
    }
    if (
      !reader ||
      response.redirected ||
      !response.ok ||
      response.headers
        .get("content-type")
        ?.split(";")[0]
        ?.trim()
        .toLowerCase() !== "application/json"
    )
      throw Error();
    if (Number(response.headers.get("content-length")) > cap)
      throw RangeError();
    const data = new Uint8Array(cap);
    let n = 0;
    for (let i = 0; i < 32768; i++) {
      const part = await reader.read();
      signal.throwIfAborted();
      if (part.done)
        return JSON.parse(
          new TextDecoder("utf8", { fatal: true }).decode(data.subarray(0, n)),
        );
      if (n + part.value.byteLength > cap) throw RangeError();
      data.set(part.value, n);
      n += part.value.byteLength;
    }
    throw RangeError();
  }
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(Error()), { once: true }),
      ),
    ]);
  } catch (e) {
    cancel();
    throw Error(
      e instanceof RangeError
        ? "Registry response is too large"
        : "Registry request failed",
    );
  } finally {
    clearTimeout(timer);
    controller.abort();
    reader?.releaseLock();
  }
}
