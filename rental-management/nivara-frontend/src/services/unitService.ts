import api from '../lib/api';
import type { AvailableUnitResponse } from '../types/api';

export const unitService = {
  /** Returns all units with status AVAILABLE, including property context. */
  availableUnits: () =>
    api.get<AvailableUnitResponse[]>('/units/available').then((r) => r.data),
};
