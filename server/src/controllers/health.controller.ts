import { Request, Response } from 'express';
import { getDatabaseStatus } from '../config/database';

export function getHealth(_req: Request, res: Response): void {
  const database = getDatabaseStatus();
  const isConnected = database === 'Connected';
  const timestamp = new Date().toISOString();

  if (!isConnected) {
    res.status(503).json({
      success: false,
      message: 'HRIDAYA API is running, but database is unavailable',
      database,
      timestamp,
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: 'HRIDAYA API is running',
    database,
    timestamp,
  });
}
