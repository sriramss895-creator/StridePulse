import type { HardwareCapabilities, WorkoutRecord } from '../domain/types';
import { formatDistance, formatDuration } from '../domain/fitnessMetrics';

export function detectHardwareCapabilities(): HardwareCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      geolocation: 'unavailable',
      accelerometer: 'unavailable',
      vibration: 'unavailable',
      wakeLock: 'unavailable',
      bluetooth: 'unavailable',
    };
  }

  const hasGeo = 'geolocation' in navigator;
  const hasMotion = 'DeviceMotionEvent' in window;
  const needsMotionPermission =
    hasMotion &&
    typeof (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> })
      .requestPermission === 'function';

  return {
    geolocation: hasGeo ? 'available' : 'unavailable',
    accelerometer: hasMotion ? (needsMotionPermission ? 'permission_needed' : 'available') : 'unavailable',
    vibration: typeof navigator.vibrate === 'function' ? 'available' : 'unavailable',
    wakeLock: 'wakeLock' in navigator ? 'available' : 'unavailable',
    bluetooth: 'bluetooth' in navigator ? 'available' : 'unavailable',
  };
}

export function triggerHapticFeedback(pattern: number | number[] = 35): boolean {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      return navigator.vibrate(pattern);
    } catch {
      return false;
    }
  }
  return false;
}

export async function requestMotionPermissionIfNeeded(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
    return 'unsupported';
  }
  const maybeReq = (
    DeviceMotionEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> }
  ).requestPermission;
  if (typeof maybeReq === 'function') {
    try {
      const res = await maybeReq();
      return res === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}

export async function requestScreenWakeLock(): Promise<WakeLockSentinel | null> {
  if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
    try {
      return await navigator.wakeLock.request('screen');
    } catch {
      return null;
    }
  }
  return null;
}

export async function releaseScreenWakeLock(sentinel: WakeLockSentinel | null): Promise<void> {
  if (sentinel && !sentinel.released) {
    try {
      await sentinel.release();
    } catch {
      // Ignore already released sentinel
    }
  }
}

export interface BluetoothHeartRateConnection {
  deviceName: string;
  disconnect: () => void;
}

export async function connectHeartRateMonitor(
  onHeartRate: (bpm: number) => void,
  onDisconnect: () => void
): Promise<BluetoothHeartRateConnection> {
  const nav = navigator as unknown as {
    bluetooth?: {
      requestDevice: (opts: unknown) => Promise<{
        name?: string;
        gatt?: {
          connect: () => Promise<{
            getPrimaryService: (uuid: string) => Promise<{
              getCharacteristic: (uuid: string) => Promise<{
                startNotifications: () => Promise<void>;
                addEventListener: (ev: string, cb: (e: Event) => void) => void;
              }>;
            }>;
          }>;
          disconnect: () => void;
        };
        addEventListener: (ev: string, cb: () => void) => void;
      }>;
    };
  };

  if (!nav.bluetooth) {
    throw new Error('Web Bluetooth is not supported in this browser.');
  }

  const device = await nav.bluetooth.requestDevice({
    filters: [{ services: ['heart_rate'] }],
  });

  device.addEventListener('gattserverdisconnected', onDisconnect);
  const server = await device.gatt?.connect();
  if (!server) throw new Error('Unable to connect to GATT server.');

  const service = await server.getPrimaryService('heart_rate');
  const characteristic = await service.getCharacteristic('heart_rate_measurement');

  characteristic.addEventListener('characteristicvaluechanged', (event: Event) => {
    const target = event.target as unknown as { value?: DataView };
    if (!target.value) return;
    const flags = target.value.getUint8(0);
    const is16Bit = (flags & 0x01) !== 0;
    const bpm = is16Bit ? target.value.getUint16(1, true) : target.value.getUint8(1);
    onHeartRate(bpm);
  });

  await characteristic.startNotifications();

  return {
    deviceName: device.name || 'BLE Heart Rate Strap',
    disconnect: () => {
      try {
        device.gatt?.disconnect();
      } catch {
        // Ignore disconnect error
      }
    },
  };
}

export async function shareWorkoutSummary(workout: WorkoutRecord): Promise<'shared' | 'copied'> {
  const text = `${workout.title} — ${formatDistance(workout.distanceMeters)} in ${formatDuration(
    workout.durationSec
  )} (${workout.calories} kcal, ${workout.steps} steps)`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `StridePulse: ${workout.title}`,
        text,
      });
      return 'shared';
    } catch {
      // Fallback to clipboard if user cancels or platform restricts share
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  }
  return 'copied';
}
