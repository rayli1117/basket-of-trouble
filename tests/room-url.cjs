// Use the same flows with either transport. Never fall back if ICE fails.
module.exports = async function roomUrl(context, url) {
  if (!process.env.PEER_PORT) return url + '?net=local';
  const port = Number(process.env.PEER_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PEER_PORT');
  await context.addInitScript(port => {
    window.PEER_OPTIONS = {host: '127.0.0.1', port, path: '/basket', secure: false, config: {iceServers: []}};
    const send = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function (data) {
      send.call(this, data);
      console.log("ICE data sent");
      RTCDataChannel.prototype.send = send;
    };
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(...args) {
        super(...args);
        this.addEventListener('iceconnectionstatechange', () => console.log('ICE', this.iceConnectionState));
      }
    };
  }, port);
  context.on('console', msg => {
    if (msg.text().startsWith('ICE ')) console.log(msg.text());
  });
  return url;
};
