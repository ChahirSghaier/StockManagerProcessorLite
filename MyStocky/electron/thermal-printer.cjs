const net = require('net');
const dns = require('dns').promises;

const MAX_TICKET_BYTES = 2 * 1024 * 1024;

function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const octets = address.split('.').map(Number);
    return octets[0] === 10
      || octets[0] === 127
      || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
      || (octets[0] === 192 && octets[1] === 168)
      || (octets[0] === 169 && octets[1] === 254);
  }
  if (family === 6) {
    const normalized = address.toLowerCase();
    return normalized === '::1'
      || normalized.startsWith('fc')
      || normalized.startsWith('fd')
      || normalized.startsWith('fe80:');
  }
  return false;
}

async function resolvePrinterHost(host) {
  const value = String(host || '').trim();
  if (!value || value.length > 253 || /\s/.test(value)) throw new Error('Invalid printer host');
  if (value === 'localhost') return '127.0.0.1';
  if (net.isIP(value)) {
    if (!isPrivateAddress(value)) throw new Error('Printer must be on a local network');
    return value;
  }
  if (!value.toLowerCase().endsWith('.local')) throw new Error('Printer hostname must be a local address');
  const addresses = await dns.lookup(value, { all: true, verbatim: true });
  const privateAddress = addresses.find((entry) => isPrivateAddress(entry.address));
  if (!privateAddress || addresses.some((entry) => !isPrivateAddress(entry.address))) {
    throw new Error('Printer hostname must resolve only to a local address');
  }
  return privateAddress.address;
}

async function connectPrinter({ host, port, timeout = 5000 }) {
  const targetHost = await resolvePrinterHost(host);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid printer port');
  const socket = net.createConnection({ host: targetHost, port });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.destroy(new Error('Printer connection timed out'));
    }, Math.max(500, Math.min(Number(timeout) || 5000, 15000)));
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function probePrinter(config) {
  const socket = await connectPrinter(config);
  socket.end();
  return true;
}

async function sendEscPosTicket({ host, port, timeout, data, copies = 1 }) {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data || []);
  if (!bytes.length || bytes.length > MAX_TICKET_BYTES) throw new Error('Invalid ESC/POS ticket size');
  if (!Number.isInteger(copies) || copies < 1 || copies > 5) throw new Error('Invalid number of copies');
  const payload = copies === 1 ? bytes : Buffer.concat(Array(copies).fill(bytes));
  if (payload.length > MAX_TICKET_BYTES * 5) throw new Error('ESC/POS print job is too large');
  const socket = await connectPrinter({ host, port, timeout });
  return new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.end(payload, () => resolve({ success: true }));
  });
}

module.exports = { isPrivateAddress, resolvePrinterHost, probePrinter, sendEscPosTicket };
