import api from '../lib/api';
import type {
  CoordinatesResponse,
  ManagerAssignmentResponse,
  PropertyDetailResponse,
  PropertyImageResponse,
  PropertyMapResponse,
  PropertyRequest,
  PropertyResponse,
  UnitRequest,
  UnitResponse,
  UserSummaryResponse,
} from '../types/api';

export function getImageUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const baseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:8080').replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${cleanPath}`;
}

export function getMapFileUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const baseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:8080').replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${cleanPath}`;
}

export const propertyService = {
  list: () =>
    api.get<PropertyResponse[]>('/properties').then((r) => r.data),

  /** Returns PropertyDetailResponse (includes units, managers, stat counts, coordinates, mapUrl) */
  get: (id: number) =>
    api.get<PropertyDetailResponse>(`/properties/${id}`).then((r) => r.data),

  create: (data: PropertyRequest) =>
    api.post<PropertyResponse>('/properties', data).then((r) => r.data),

  update: (id: number, data: PropertyRequest) =>
    api.put<PropertyResponse>(`/properties/${id}`, data).then((r) => r.data),

  delete: (id: number) =>
    api.delete(`/properties/${id}`),

  listManagers: (propertyId: number) =>
    api.get<ManagerAssignmentResponse[]>(`/properties/${propertyId}/managers`).then((r) => r.data),

  assignManager: (propertyId: number, managerId: number) =>
    api.post(`/properties/${propertyId}/managers/${managerId}`),

  removeManager: (propertyId: number, managerId: number) =>
    api.delete(`/properties/${propertyId}/managers/${managerId}`),

  // Property Image Management
  getImages: (propertyId: number) =>
    api.get<PropertyImageResponse[]>(`/properties/${propertyId}/images`).then((r) => r.data),

  uploadImages: (propertyId: number, files: File[], coverIndex?: number) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    const query = coverIndex !== undefined && coverIndex !== null ? `?coverIndex=${coverIndex}` : '';
    return api
      .post<PropertyImageResponse[]>(`/properties/${propertyId}/images${query}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  deleteImage: (propertyId: number, imageId: number) =>
    api.delete(`/properties/${propertyId}/images/${imageId}`),

  setCoverImage: (propertyId: number, imageId: number) =>
    api.put<PropertyImageResponse>(`/properties/${propertyId}/images/${imageId}/cover`).then((r) => r.data),

  reorderImages: (propertyId: number, imageIds: number[]) =>
    api.put(`/properties/${propertyId}/images/order`, imageIds),

  // Property Map & Geocoding Management
  uploadMap: (propertyId: number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<PropertyMapResponse>(`/properties/${propertyId}/map-file`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  deleteMap: (propertyId: number) =>
    api.delete(`/properties/${propertyId}/map-file`),

  updateVisibility: (propertyId: number, published: boolean) =>
    api.patch<PropertyResponse>(`/properties/${propertyId}/visibility`, { published }).then((r) => r.data),

  getMapInfo: (propertyId: number) =>
    api.get<PropertyMapResponse>(`/properties/${propertyId}/map-info`).then((r) => r.data),

  geocodeAddress: (address: string) =>
    api
      .get<CoordinatesResponse>(`/properties/geocode`, { params: { address } })
      .then((r) => r.data)
      .catch(() => null),
};

export const unitService = {
  list: (propertyId: number) =>
    api.get<UnitResponse[]>(`/properties/${propertyId}/units`).then((r) => r.data),

  create: (propertyId: number, data: UnitRequest) =>
    api.post<UnitResponse>(`/properties/${propertyId}/units`, data).then((r) => r.data),

  update: (propertyId: number, unitId: number, data: UnitRequest) =>
    api.put<UnitResponse>(`/properties/${propertyId}/units/${unitId}`, data).then((r) => r.data),

  delete: (propertyId: number, unitId: number) =>
    api.delete(`/properties/${propertyId}/units/${unitId}`),
};

export const userDirectoryService = {
  listManagers: () =>
    api.get<UserSummaryResponse[]>('/users?role=MANAGER').then((r) => r.data),
  listStaff: () =>
    api.get<UserSummaryResponse[]>('/users?role=MAINTENANCE_STAFF').then((r) => r.data),
};
