import { QualityPreset } from './types';

export interface GraphicsQualityConfig {
  id: QualityPreset;
  shaderTier: 0 | 1 | 2;
  maxDprDesktop: number;
  maxDprMobile: number;
  cullDist: number;
  cameraFar: number;
  shadowsEnabled: boolean;
  shadowMapDesktop: number;
  shadowMapMobile: number;
  shadowExtent: number;
  iblScale: number;
  windScale: number;
  bloomMode: 'off' | 'night' | 'always';
  cinematicGrade: boolean;
  speedBlur: boolean;
  grassTufts: boolean;
}

export const GRAPHICS_QUALITY_CONFIG: Record<QualityPreset, GraphicsQualityConfig> = {
  ringan: {
    id: 'ringan',
    shaderTier: 0,
    maxDprDesktop: 1.0,
    maxDprMobile: 0.85,
    cullDist: 85,
    cameraFar: 1550,
    shadowsEnabled: false,
    shadowMapDesktop: 0,
    shadowMapMobile: 0,
    shadowExtent: 0,
    iblScale: 0,
    windScale: 0,
    bloomMode: 'off',
    cinematicGrade: false,
    speedBlur: false,
    grassTufts: false,
  },
  standar: {
    id: 'standar',
    shaderTier: 1,
    maxDprDesktop: 1.25,
    maxDprMobile: 1.15,
    cullDist: 130,
    cameraFar: 1550,
    shadowsEnabled: true,
    shadowMapDesktop: 512,
    shadowMapMobile: 512,
    shadowExtent: 44,
    iblScale: 0.78,
    windScale: 0.75,
    bloomMode: 'night',
    cinematicGrade: true,
    speedBlur: false,
    grassTufts: true,
  },
  tinggi: {
    id: 'tinggi',
    shaderTier: 2,
    maxDprDesktop: 1.75,
    maxDprMobile: 1.5,
    cullDist: 180,
    cameraFar: 1550,
    shadowsEnabled: true,
    shadowMapDesktop: 2048,
    shadowMapMobile: 1024,
    shadowExtent: 62,
    iblScale: 1.0,
    windScale: 1.0,
    bloomMode: 'always',
    cinematicGrade: true,
    speedBlur: true,
    grassTufts: true,
  },
};
