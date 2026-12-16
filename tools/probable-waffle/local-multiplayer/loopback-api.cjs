const { Server } = require("node:net");

// The built API calls listen(port). Restrict that call in this child process
// so the disposable identity fixture cannot be used from another machine.
const listen = Server.prototype.listen;
Server.prototype.listen = function (...args) {
  if (Number(args[0]) === 3333 && typeof args[1] !== "string") {
    args.splice(1, 0, "127.0.0.1");
  }
  return listen.apply(this, args);
};
