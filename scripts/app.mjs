// Inicia o app (Expo) e mostra os códigos de login no mesmo terminal.
//   node scripts/app.mjs [--android | --web]
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { localStack } from './local.mjs';
import { watchCodes } from './otp.mjs';

const VIRTUAL = /vethernet|wsl|hyper-v|docker|virtualbox|vmware|vbox|loopback|tailscale|zerotier|bluetooth|^br-|^veth/i;

/** Endereço da rede real. O Expo às vezes escolhe a rede virtual do WSL ou do Docker, inacessível ao celular. */
export function lanAddress(interfaces = networkInterfaces()) {
  const found = Object.entries(interfaces)
    .filter(([name]) => !VIRTUAL.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
  return found.find((a) => a.startsWith('192.168.')) ?? found[0];
}

function start() {
  const flag = process.argv.slice(2).find((a) => a === '--android' || a === '--web');
  const env = { ...process.env };
  if (!env.REACT_NATIVE_PACKAGER_HOSTNAME) {
    const address = lanAddress();
    if (address) env.REACT_NATIVE_PACKAGER_HOSTNAME = address;
    else console.log('Sem rede Wi-Fi ou cabo: o emulador funciona, mas o celular físico não vai conectar.');
  }
  const expo = spawn('npx', ['expo', 'start', ...(flag ? [flag] : [])], {
    cwd: 'apps/mobile',
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  // Ctrl+C chega ao Expo; este processo só espera ele terminar.
  process.on('SIGINT', () => {});
  expo.on('exit', (code) => process.exit(code ?? 0));
  void watchCodes(() => localStack().db);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) start();
