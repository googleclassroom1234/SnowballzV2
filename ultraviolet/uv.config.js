(() => {
  const configUrl = typeof document !== "undefined" && document.currentScript
    ? document.currentScript.src
    : new URL("./ultraviolet/uv.config.js", self.location.href).href;
  const base = new URL("./", configUrl);
  self.__uv$config = {
    prefix: new URL("service/", base).pathname,
    encodeUrl: Ultraviolet.codec.xor.encode,
    decodeUrl: Ultraviolet.codec.xor.decode,
    handler: new URL("uv.handler.js", base).pathname,
    client: new URL("uv.client.js", base).pathname,
    bundle: new URL("uv.bundle.js", base).pathname,
    config: new URL("uv.config.js", base).pathname,
    sw: new URL("uv.sw.js", base).pathname
  };
})();
