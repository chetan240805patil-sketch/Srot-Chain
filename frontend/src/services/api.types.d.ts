export type UserRole = 'farmer' | 'distributor' | 'transporter' | 'factory' | 'admin';
export type BatchType = 'input' | 'produce';
export type CheckpointType = 'pickup' | 'transit' | 'delivery';
export type JsonScalar = string | number | boolean | null;
export type JsonValue = JsonScalar | JsonObject | JsonValue[];

export interface JsonObject {
  [key: string]: JsonValue | undefined;
}

export interface BlockchainFields {
  txHash?: string | null;
  blockNumber?: number | null;
  contractAddress?: string | null;
  network?: string;
  explorerUrl?: string | null;
  simulated?: boolean;
}

export interface User extends JsonObject {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status?: string;
}

export interface Batch extends JsonObject, BlockchainFields {
  id: string;
  status?: string;
  farmer?: string;
  distributor?: string;
  transporter?: string;
  dest?: string;
  qty?: number;
  declared?: number;
  unit?: string;
  crop?: string;
  product?: string;
  grade?: string;
}

export interface Receipt extends JsonObject, BlockchainFields {
  id: string;
  batch: string;
  qtyReceived?: number;
  gradeReceived?: string;
  mismatch?: boolean;
  at?: string;
}

export interface Checkpoint extends JsonObject, BlockchainFields {
  id: string;
  batch: string;
  type: CheckpointType;
  at: string;
}

export interface Payment extends JsonObject, BlockchainFields {
  id: string;
  batch: string;
  amount: number;
  status: string;
}

export interface Dispute extends JsonObject, BlockchainFields {
  id: string;
  batch: string;
  status: string;
  raisedAt?: string;
}

export interface Notification extends JsonObject {
  id: string;
  read?: boolean;
}

export interface LoginSuccess {
  user: User;
  accessToken: string;
}

export interface LoginStatus {
  status?: string;
  state?: string;
  message?: string;
  user?: User;
  accessToken?: string;
}

export interface ReceiptConfirmation {
  batch: Batch;
  receipt: Receipt;
  mismatch: boolean;
}

export interface ProduceReceiptResult {
  receipt: Receipt;
  batch: Batch;
  mismatch: boolean;
  evaluation: JsonObject;
  gradeDowngrade: boolean;
  payment: Payment | null;
}

export interface ProduceBatchStatus {
  id: string;
  status: string;
  latestPing: JsonObject | null;
}

export interface VerifyResult {
  batch: Batch;
  batchType: BatchType;
  checkpoints: Checkpoint[];
  receipt: Receipt | null;
  payment: Payment | null;
  dispute: Dispute | null;
  events: JsonObject[];
  onChainRecord: JsonObject;
  onChainHash: string;
  computedHash: string;
  differingFields: JsonObject[];
  latestPing: JsonObject | null;
}

export interface ChainStatus extends JsonObject {
  network: string;
  chainId: number;
  blockNumber: number;
  simulated: boolean;
  pendingWrites: number;
  failedWrites: number;
}

export interface AnalyticsSummary extends JsonObject {
  mismatchCount: number;
  averageDeliveryHours: number;
  payments: JsonObject;
}

export interface CropPriceSeries extends JsonObject {
  crop: string;
  prices: number[];
  dates: string[];
}

export interface ApiContract {
  auth: {
    demoCredentials(role: UserRole): Promise<{ email: string; password: string }>;
    register(payload: JsonObject): Promise<{ message: string; user: User }>;
    login(email: string, password: string): Promise<LoginSuccess | LoginStatus>;
    me(): Promise<{ user: User | null }>;
    logout(): Promise<{ success: boolean }>;
  };
  users: {
    pending(): Promise<User[]>;
    approve(id: string): Promise<User>;
    reject(id: string, reason: string): Promise<{ id: string; rejected: boolean; rejectionReason: string }>;
    suspend(id: string): Promise<User>;
    activate(id: string): Promise<User>;
    list(): Promise<User[]>;
  };
  inputBatches: {
    list(): Promise<Batch[]>;
    get(id: string): Promise<Batch>;
    create(payload: JsonObject): Promise<Batch>;
    assign(id: string, payload: JsonObject): Promise<Batch>;
    confirmReceipt(id: string, payload: JsonObject): Promise<ReceiptConfirmation>;
  };
  produceBatches: {
    list(): Promise<Batch[]>;
    get(id: string): Promise<Batch>;
    create(payload: JsonObject): Promise<Batch>;
    status(id: string): Promise<ProduceBatchStatus>;
    receive(id: string, payload: JsonObject): Promise<ProduceReceiptResult>;
  };
  checkpoints: {
    scan(payload: JsonObject): Promise<Checkpoint>;
    ping(batchId: string, gps: JsonObject): Promise<JsonObject>;
    listFor(batchId: string): Promise<Checkpoint[]>;
  };
  payments: {
    list(): Promise<Payment[]>;
    create(payload: JsonObject): Promise<Payment>;
    updatePending(id: string, payload: JsonObject): Promise<Payment>;
    markPaid(id: string, payload: JsonObject): Promise<Payment>;
  };
  disputes: {
    list(): Promise<Dispute[]>;
    raise(payload: JsonObject): Promise<Dispute>;
    review(id: string): Promise<JsonObject>;
    resolve(id: string, payload: JsonObject): Promise<Dispute>;
  };
  notifications: {
    list(): Promise<Notification[]>;
    markRead(id: string): Promise<{ id: string; read: boolean }>;
    markAllRead(): Promise<{ ok: boolean }>;
  };
  market: {
    prices(crop?: string): Promise<CropPriceSeries | Record<string, number[] | string[]>>;
  };
  verify: {
    lookup(batchId: string): Promise<VerifyResult>;
    toggleDemoCorruption(): Promise<{ corrupted: boolean; batchId: string; field?: string }>;
  };
  chain: {
    status(): Promise<ChainStatus>;
    retryFailedWrites(): Promise<{ retried: number }>;
  };
  analytics: {
    summary(): Promise<AnalyticsSummary>;
  };
  activity: {
    list(): Promise<JsonObject[]>;
  };
}
