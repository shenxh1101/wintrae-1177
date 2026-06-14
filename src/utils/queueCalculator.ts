export interface QueueCalculationInput {
  queuePosition: number;
  processingTimePerItem: number;
  concurrentHandlers?: number;
}

export interface QueueCalculationResult {
  estimatedWaitMinutes: number;
  estimatedWaitSeconds: number;
  formattedWaitTime: string;
  position: number;
  itemsAhead: number;
}

function validateInput(input: QueueCalculationInput): void {
  if (input.queuePosition < 0) {
    throw new Error('队列位置不能为负数');
  }
  if (input.processingTimePerItem <= 0) {
    throw new Error('处理时间必须大于0');
  }
  if (input.concurrentHandlers !== undefined && input.concurrentHandlers < 1) {
    throw new Error('并发处理数必须大于等于1');
  }
}

function formatTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  const parts: string[] = [];

  if (hours > 0) {
    parts.push(`${hours}小时`);
  }
  if (minutes > 0) {
    parts.push(`${minutes}分钟`);
  }
  if (seconds > 0 && hours === 0) {
    parts.push(`${seconds}秒`);
  }

  if (parts.length === 0) {
    return '即将处理';
  }

  return parts.join('');
}

export function calculateWaitTime(input: QueueCalculationInput): QueueCalculationResult {
  validateInput(input);

  const { queuePosition, processingTimePerItem, concurrentHandlers = 1 } = input;

  const itemsAhead = queuePosition > 0 ? queuePosition - 1 : 0;
  const effectiveParallelItems = Math.min(itemsAhead, concurrentHandlers);
  const fullCycles = Math.floor(itemsAhead / concurrentHandlers);
  const remainingItems = itemsAhead % concurrentHandlers;

  let totalWaitSeconds: number;

  if (itemsAhead === 0) {
    totalWaitSeconds = 0;
  } else if (concurrentHandlers >= itemsAhead) {
    totalWaitSeconds = processingTimePerItem;
  } else {
    totalWaitSeconds = fullCycles * processingTimePerItem;
    if (remainingItems > 0) {
      totalWaitSeconds += processingTimePerItem;
    }
  }

  const estimatedWaitMinutes = Math.ceil(totalWaitSeconds / 60);
  const estimatedWaitSeconds = Math.ceil(totalWaitSeconds);

  return {
    estimatedWaitMinutes,
    estimatedWaitSeconds,
    formattedWaitTime: formatTime(estimatedWaitSeconds),
    position: queuePosition,
    itemsAhead,
  };
}

export function calculateMultipleWaitTimes(
  positions: number[],
  processingTimePerItem: number,
  concurrentHandlers?: number
): QueueCalculationResult[] {
  return positions.map((position) =>
    calculateWaitTime({
      queuePosition: position,
      processingTimePerItem,
      concurrentHandlers,
    })
  );
}
