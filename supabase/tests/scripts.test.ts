import { describe, expect, it } from 'vitest';
// @ts-expect-error script em JavaScript puro
import { lanAddress } from '../../scripts/app.mjs';

const v4 = (address: string, internal = false) => [{ address, family: 'IPv4', internal }];

describe('endereço para o celular', () => {
  it('ignora redes virtuais do Windows', () => {
    expect(
      lanAddress({
        'vEthernet (WSL)': v4('172.18.128.1'),
        'Loopback Pseudo-Interface 1': v4('127.0.0.1', true),
        Ethernet: v4('192.168.1.25'),
      }),
    ).toBe('192.168.1.25');
    expect(lanAddress({ 'vEthernet (WSL)': v4('172.18.128.1'), 'Wi-Fi': v4('10.0.0.7') })).toBe('10.0.0.7');
    expect(lanAddress({ 'vEthernet (WSL)': v4('172.18.128.1'), 'Wi-Fi': v4('169.254.3.4') })).toBeUndefined();
  });
});
