'use client';

/**
 * API Service Initialization
 * Initialize API service on client-side
 */

import { APIService } from './index';
import { API_CONFIG } from '@/config/api.config';

// Initialize API Service when this module is imported (client-side only)
if (typeof window !== 'undefined') {
  APIService.initialize(API_CONFIG.BASE_URL);
}

