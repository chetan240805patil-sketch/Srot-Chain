export const DEMO_ENABLED = import.meta.env.VITE_DEMO_LOGIN === 'true';

export const DEMO_ACCOUNTS = {
  farmer: {
    label: 'Farmer',
    email: 'rajesh.patil@srot-chain.in',
    password: 'srotchain-demo',
  },
  distributor: {
    label: 'Distributor',
    email: 'meera.shah@srot-chain.in',
    password: 'srotchain-demo',
  },
  transporter: {
    label: 'Transporter',
    email: 'arjun.more@srot-chain.in',
    password: 'srotchain-demo',
  },
  factory: {
    label: 'Factory',
    email: 'ananya.factory@srot-chain.in',
    password: 'srotchain-demo',
  },
  admin: {
    label: 'Admin',
    email: 'admin@srot-chain.in',
    password: 'srotchain-demo',
  },
};
