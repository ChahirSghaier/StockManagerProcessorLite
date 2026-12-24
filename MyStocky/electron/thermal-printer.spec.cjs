const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { isPrivateAddress, probePrinter, sendEscPosTicket } = require('./thermal-printer.cjs');

test('printer bridge accepts local addresses and rejects public IPs', () => {
  assert.equal(isPrivateAddress('192.168.1.50'), true);
  assert.equal(isPrivateAddress('10.0.0.12'), true);
  assert.equal(isPrivateAddress('8.8.8.8'), false);
  assert.equal(isPrivateAddress('2001:4860:4860::8888'), false);
});

test('printer bridge sends bytes and probes availability without a ticket', async (t) => {
  const received = [];
  const server = net.createServer((socket) => socket.on('data', (chunk) => received.push(chunk)));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const port = server.address().port;

  assert.equal(await probePrinter({ host: '127.0.0.1', port, timeout: 1000 }), true);
  const result = await sendEscPosTicket({ host: '127.0.0.1', port, timeout: 1000, data: Buffer.from([0x1b, 0x40]) });
  assert.deepEqual(result, { success: true });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(Buffer.concat(received), Buffer.from([0x1b, 0x40]));
});

test('printer bridge rejects invalid ports and empty tickets', async () => {
  await assert.rejects(() => probePrinter({ host: '127.0.0.1', port: 70000 }), /Invalid printer port/);
  await assert.rejects(() => sendEscPosTicket({ host: '127.0.0.1', port: 9100, data: Buffer.alloc(0) }), /Invalid ESC\/POS ticket size/);
});
