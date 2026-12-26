export const CHAIN = {
  network: 'Polygon Amoy',
  chainId: 80002,
  currency: 'POL',
  contract: import.meta.env.VITE_CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000',
  explorerBase: 'https://amoy.polygonscan.com',
  simulated: true,
};

export const txUrl = (hash) => `${CHAIN.explorerBase}/tx/${hash}`;
export const addrUrl = (address) => `${CHAIN.explorerBase}/address/${address}`;
