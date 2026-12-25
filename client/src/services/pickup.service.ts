import api from './api';
import type {
  PickupHandoverStage,
  PickupTargetType,
  SafePickupCoordinationDto,
} from '../types/pickup';

export async function fetchPickupCoordinationApi(
  targetType: PickupTargetType,
  targetId: string
): Promise<SafePickupCoordinationDto> {
  const response = await api.get<{
    success: boolean;
    data: {
      coordination?: SafePickupCoordinationDto;
      pickupCoordination?: SafePickupCoordinationDto;
    };
  }>(`/pickup/${targetType}/${targetId}`);
  return (response.data.data.coordination ??
    response.data.data.pickupCoordination)!;
}

export async function proposePickupScheduleApi(
  targetType: PickupTargetType,
  targetId: string,
  payload: {
    method: string;
    scheduledDate: string;
    scheduledTimeSlot: string;
    pickupLocation: string;
    instructions?: string;
  }
): Promise<SafePickupCoordinationDto> {
  const response = await api.post<{
    success: boolean;
    data: {
      coordination?: SafePickupCoordinationDto;
      pickupCoordination?: SafePickupCoordinationDto;
    };
  }>(`/pickup/${targetType}/${targetId}/propose`, payload);
  return (response.data.data.coordination ??
    response.data.data.pickupCoordination)!;
}

export async function respondToPickupProposalApi(
  targetType: PickupTargetType,
  targetId: string,
  payload: {
    action: 'ACCEPT' | 'REJECT';
    proposalVersion: number;
    rejectionReason?: string;
  }
): Promise<SafePickupCoordinationDto> {
  const response = await api.post<{
    success: boolean;
    data: {
      coordination?: SafePickupCoordinationDto;
      pickupCoordination?: SafePickupCoordinationDto;
    };
  }>(`/pickup/${targetType}/${targetId}/respond`, payload);
  return (response.data.data.coordination ??
    response.data.data.pickupCoordination)!;
}

export async function advancePickupHandoverStageApi(
  targetType: PickupTargetType,
  targetId: string,
  payload: {
    stage: PickupHandoverStage;
    travelConfirmed?: boolean;
    note?: string;
  }
): Promise<SafePickupCoordinationDto> {
  const response = await api.post<{
    success: boolean;
    data: {
      coordination?: SafePickupCoordinationDto;
      pickupCoordination?: SafePickupCoordinationDto;
    };
  }>(`/pickup/${targetType}/${targetId}/stage`, payload);
  return (response.data.data.coordination ??
    response.data.data.pickupCoordination)!;
}

export async function requestDeliveryOtpApi(
  targetType: PickupTargetType,
  targetId: string
): Promise<SafePickupCoordinationDto> {
  const response = await api.post<{
    success: boolean;
    data: {
      coordination?: SafePickupCoordinationDto;
      pickupCoordination?: SafePickupCoordinationDto;
    };
  }>(`/pickup/${targetType}/${targetId}/otp/request`);
  return (response.data.data.coordination ??
    response.data.data.pickupCoordination)!;
}

export async function verifyDeliveryOtpApi(
  targetType: PickupTargetType,
  targetId: string,
  payload: {
    otp: string;
    acknowledgementConfirmed: boolean;
  }
): Promise<SafePickupCoordinationDto> {
  const response = await api.post<{
    success: boolean;
    data: {
      coordination?: SafePickupCoordinationDto;
      pickupCoordination?: SafePickupCoordinationDto;
    };
  }>(`/pickup/${targetType}/${targetId}/otp/verify`, payload);
  return (response.data.data.coordination ??
    response.data.data.pickupCoordination)!;
}

export async function downloadDeliveryReceiptApi(
  targetType: PickupTargetType,
  targetId: string,
  receiptNumber?: string | null
): Promise<void> {
  const response = await api.get<Blob>(
    `/pickup/${targetType}/${targetId}/receipt`,
    { responseType: 'blob' }
  );
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${receiptNumber || `HRIDAYA-Receipt-${targetId.slice(-6).toUpperCase()}`}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
