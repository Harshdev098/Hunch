import { configureStore } from '@reduxjs/toolkit';
import market from './slices/MarketSlice';

export const store = configureStore({ reducer: { market } });

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
