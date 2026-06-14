interface StoreSequence {
  current: number;
  lastResetDate: string;
}

const sequenceStore = new Map<string, StoreSequence>();

function getDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function resetIfNeeded(storePrefix: string): void {
  const today = getDateKey();
  const storeData = sequenceStore.get(storePrefix);

  if (!storeData || storeData.lastResetDate !== today) {
    sequenceStore.set(storePrefix, {
      current: 0,
      lastResetDate: today,
    });
  }
}

function validatePrefix(prefix: string): void {
  if (!/^[A-Z]{1,2}$/.test(prefix)) {
    throw new Error('门店前缀必须是1-2位大写字母');
  }
}

export function generatePickupNumber(storePrefix: string): string {
  validatePrefix(storePrefix);
  resetIfNeeded(storePrefix);

  const storeData = sequenceStore.get(storePrefix)!;
  storeData.current += 1;

  if (storeData.current > 999) {
    throw new Error('当日取件号已超过最大限制(999)');
  }

  const sequence = String(storeData.current).padStart(3, '0');
  return `${storePrefix}${sequence}`;
}

export function getCurrentSequence(storePrefix: string): number {
  validatePrefix(storePrefix);
  resetIfNeeded(storePrefix);
  return sequenceStore.get(storePrefix)!.current;
}

export function resetSequence(storePrefix: string): void {
  validatePrefix(storePrefix);
  sequenceStore.set(storePrefix, {
    current: 0,
    lastResetDate: getDateKey(),
  });
}

export function parsePickupNumber(pickupNumber: string): {
  storePrefix: string;
  sequence: number;
} {
  const match = /^([A-Z]{1,2})(\d{3})$/.exec(pickupNumber);
  if (!match) {
    throw new Error('无效的取件号格式');
  }
  return {
    storePrefix: match[1],
    sequence: parseInt(match[2], 10),
  };
}
