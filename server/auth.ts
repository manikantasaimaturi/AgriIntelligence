import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getDb, saveDatabase } from './db.ts';
import type { AuditLog, PublicUser, User, UserRole } from './types.ts';

const JWT_SECRET =
  process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export interface AuthPayload {
  sub: string;
  role: UserRole;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export function sanitizeUser(user: User): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    mobile: user.mobile,
    email: user.email,
    role: user.role,
    approvalStatus: user.approvalStatus,
    state: user.state,
    district: user.district,
    village: user.village,
    location: user.location,
    selectedCrops: user.selectedCrops,
    favoriteMarkets: user.favoriteMarkets,
    preferredLanguage: user.preferredLanguage,
    assignedMarketYardId: user.assignedMarketYardId,
    designation: user.designation,
    employeeId: user.employeeId,
    businessName: user.businessName,
    licenseNumber: user.licenseNumber,
    createdAt: user.createdAt,
  };
}

export function signToken(user: User): string {
  const payload: AuthPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    const db = getDb();
    const user = db.users.find((u) => u.id === decoded.sub);
    if (!user) {
      res.status(401).json({ error: 'Session expired or account not found.' });
      return;
    }
    if (user.approvalStatus === 'suspended') {
      res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function verifyOptionalToken(authHeader?: string): User | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(authHeader.slice('Bearer '.length).trim(), JWT_SECRET) as AuthPayload;
    const db = getDb();
    const user = db.users.find((u) => u.id === decoded.sub);
    if (!user || user.approvalStatus === 'suspended') return null;
    return user;
  } catch {
    return null;
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      writeAuditLog({
        actorUserId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        resourceType: 'Endpoint',
        resourceId: req.path,
        details: `Role ${req.user.role} attempted to access route requiring [${allowedRoles.join(', ')}]`,
        severity: 'warning',
      });
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export function requireApprovedOfficial(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'official') {
    res.status(403).json({ error: 'Market yard official access required.' });
    return;
  }
  if (req.user.approvalStatus !== 'approved') {
    res.status(403).json({
      error:
        req.user.approvalStatus === 'pending'
          ? 'Your official account is awaiting administrator verification.'
          : 'Your official account application was rejected.',
    });
    return;
  }
  if (!req.user.assignedMarketYardId) {
    res.status(403).json({ error: 'No market yard is assigned to this official account.' });
    return;
  }
  next();
}

export function writeAuditLog(entry: Omit<AuditLog, 'id' | 'createdAt'>): void {
  const db = getDb();
  const log: AuditLog = {
    ...entry,
    id: `aud_${crypto.randomUUID().slice(0, 10)}`,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
  saveDatabase(db);
}

export function isAdminConfigured(): boolean {
  const db = getDb();
  return (
    Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) ||
    db.meta.adminClaimed ||
    db.users.some((u) => u.role === 'admin')
  );
}
