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
