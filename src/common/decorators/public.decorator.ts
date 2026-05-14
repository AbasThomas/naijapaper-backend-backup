import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PREMIUM_KEY = 'requiresPremium';
export const Premium = () => SetMetadata(PREMIUM_KEY, true);
