/**
 * F-05 执行提交 · 前端 API 封装与浏览器能力适配
 * 对齐 01-API契约与数据模型.md §2.3 / §2.4 / §5 / §6。
 *
 * 纪律：
 * - 所有站内请求复用 api.ts 的 request（统一 {code,message,data,request_id} 解包、Bearer、幂等键）；
 * - S3 预签名直传是站外 absolute URL，不能走 request，单独用原生 fetch；
 * - 浏览器能力（Web Crypto / Geolocation）全部 try-catch 降级，页面不白屏。
 */

import { ApiError, request } from '@/lib/api';
import type {
  DeviceSignals,
  GeoPoint,
  SubmissionCreateResult,
  SubmissionDetail,
  SubmissionStatus,
  SubmitProofBody,
  UploadContentType,
  UploadUrlResult,
} from '@/lib/types';

/** 文案硬拒口径：中文按字符计，UI 与后端 40002 保持一致 */
export const MIN_TEXT_LENGTH = 10;
export const MAX_TEXT_LENGTH = 2000; // 对齐 submissions.text_content VARCHAR(2000)
export const GPS_RADIUS_METERS = 500;

/** 本地拍照证据：文件 + 预览 + 原图 SHA-256 */
export interface PhotoProof {
  file: File;
  previewUrl: string;
  sha256: string;
  contentType: UploadContentType;
  sizeBytes: number;
  name: string;
}

/** GPS 证据：source=manual 为无权限时的占位降级，服务端仍需二次校验 */
export interface GpsProof extends GeoPoint {
  accuracy?: number;
  source: 'geolocation' | 'manual';
  capturedAt?: string;
}

export interface ErrorCopy {
  title: string;
  description: string;
}

const CONTENT_TYPES: UploadContentType[] = ['image/jpeg', 'image/heic', 'image/png'];

/** 契约 content_type 仅允许 jpeg/heic/png；其他浏览器格式直接提示换图，不冒充类型上传 */
export function toUploadContentType(file: File): UploadContentType | null {
  const raw = file.type.toLowerCase();
  if (CONTENT_TYPES.includes(raw as UploadContentType)) return raw as UploadContentType;
  if (raw === 'image/jpg') return 'image/jpeg';
  if (raw === 'image/heif') return 'image/heic';
  return null;
}

/** 原图 SHA-256：Web Crypto API，必须在安全上下文（HTTPS / localhost）下可用 */
export async function computeSha256(file: Blob): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure connection required to prepare your photo. Please use HTTPS.');
  }
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** RFC 3339 UTC，对齐 A-2/A-5 时间窗基准 */
export function isoNow(): string {
  return new Date().toISOString();
}

/**
 * A-6 Web 端 device_signals：
 * - platform=web；Web 无 mock provider 直接检测信号，显式 false + 空包名
 * - https 来自 location.protocol；accuracy 来自 geolocation 结果（手动输入时省略）
 */
export function buildDeviceSignals(accuracy?: number): DeviceSignals {
  return {
    platform: 'web',
    is_from_mock_provider: false,
    mock_app_packages: [],
    ...(typeof accuracy === 'number' && Number.isFinite(accuracy) ? { accuracy } : {}),
    https:
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:',
  };
}

/** Haversine 距离（米）：仅用于前端提示，最终距离判定以服务端 PostGIS 为准 */
export function distanceMeters(from: GeoPoint, to: GeoPoint): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** 错误码 → 02 §5.2 文案契约：只给下一步动作，不裸显错误码 */
export function submissionErrorCopy(error: unknown): ErrorCopy {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 40002:
        return {
          title: 'A few more words needed',
          description: 'Add at least 10 characters about your experience.',
        };
      case 40003:
        return {
          title: 'Move closer to the quest',
          description: "You're outside the 500m zone — move closer and try again.",
        };
      case 40004:
        return {
          title: 'No submissions left',
          description: 'You have already submitted or used your one resubmit.',
        };
      case 40005:
        return {
          title: 'Photo not accepted',
          description: 'Use a JPG, PNG or HEIC photo within the size limit, then retry.',
        };
      case 40006:
        return {
          title: 'Please take a new photo',
          description: "Uploaded/old images aren't accepted — take a live photo now.",
        };
      case 30005:
        return {
          title: 'Accept this experience first',
          description: 'Your own participation is required before handing in proof — join from the quest page.',
        };
      case 30006:
        return {
          title: 'This participation is closed',
          description: 'Your current participation state does not allow another submission.',
        };
      case 20001:
        return {
          title: 'Session expired',
          description: 'Sign in again to continue your submission.',
        };
      case 20002:
        return {
          title: 'Not your quest',
          description: "You don't have access to submit proof for this quest.",
        };
      case -1:
        return {
          title: 'Connection lost',
          description: 'Your progress is saved — tap retry to continue.',
        };
      default:
        return {
          title: 'Submission failed',
          description: `${error.message || 'Please try again.'} (ref: ${error.requestId ?? 'n/a'})`,
        };
    }
  }
  if (error instanceof Error && error.message.includes('Secure connection')) {
    return {
      title: 'HTTPS required',
      description: 'Photo preparation needs a secure connection. Please open this page over HTTPS.',
    };
  }
  return {
    title: 'Submission failed',
    description: 'Connection lost. Your progress is saved — tap retry to continue.',
  };
}

/** 状态轮询终止条件：已有审核结论或进入终态 */
export function isTerminalSubmission(status: SubmissionStatus): boolean {
  return status === 'approved' || status === 'rejected' || status === 'resubmit_allowed';
}

/* ---------------------------- API 调用 ---------------------------- */

export function requestUploadUrl(
  body: {
    task_id: number;
    content_type: UploadContentType;
    sha256: string;
    size_bytes: number;
  },
  idempotencyKey?: string,
): Promise<UploadUrlResult> {
  return request<UploadUrlResult>('POST', '/submissions/upload-url', {
    auth: true,
    body,
    idempotencyKey,
  });
}

/** S3 预签名直传：站外 URL，不走 api.ts 的 /api/v1 前缀 */
export async function uploadToPresignedUrl(params: {
  uploadUrl: string;
  method: string;
  contentType: UploadContentType;
  file: File;
}): Promise<void> {
  let response: Response;
  try {
    response = await fetch(params.uploadUrl, {
      method: params.method || 'PUT',
      headers: { 'Content-Type': params.contentType },
      body: params.file,
    });
  } catch {
    throw new ApiError('Upload failed. Your draft is saved — tap to retry.', -1, 0);
  }
  if (!response.ok) {
    throw new ApiError(
      `Upload failed (${response.status}). Your draft is saved — tap to retry.`,
      40005,
      response.status,
    );
  }
}

export function createSubmission(
  body: SubmitProofBody,
  idempotencyKey?: string,
): Promise<SubmissionCreateResult> {
  return request<SubmissionCreateResult>('POST', '/submissions', {
    auth: true,
    body,
    idempotencyKey,
  });
}

export function fetchSubmission(id: number): Promise<SubmissionDetail> {
  return request<SubmissionDetail>('GET', `/submissions/${id}`, { auth: true });
}

export function retrySubmission(
  id: number,
  objectKey?: string,
  idempotencyKey?: string,
): Promise<{ submission_id?: number; status?: string; resubmit_available?: boolean }> {
  return request<{
    submission_id?: number;
    status?: string;
    resubmit_available?: boolean;
  }>('POST', `/submissions/${id}/retry`, {
    auth: true,
    body: objectKey ? { object_key: objectKey } : undefined,
    idempotencyKey,
  });
}
