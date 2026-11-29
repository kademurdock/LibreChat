/**
 * Kade, Nov 28 2026: GET /api/agents/:id handed `v1.getAgent` to Express bare, so
 * Express's `next` arrived as getAgent's third argument, `expandProperties`. It is
 * truthy, so every VIEW-only reader got the whole agent (instructions, actions,
 * files, every saved version). These tests pin the route wiring.
 */
const express = require('express');
const request = require('supertest');
const { PermissionBits } = require('librechat-data-provider');

jest.mock('@librechat/api', () => ({
  generateCheckAccess: () => (_req, _res, next) => next(),
}));

jest.mock('~/server/middleware', () => ({
  requireJwtAuth: (req, _res, next) => {
    req.user = { id: 'viewer-1', role: 'USER' };
    next();
  },
  configMiddleware: (_req, _res, next) => next(),
  canAccessAgentResource: jest.fn((options) => (req, _res, next) => {
    req.requiredPermission = options.requiredPermission;
    next();
  }),
}));

jest.mock('~/server/controllers/agents/v1', () => {
  const handlers = {};
  return new Proxy(handlers, {
    get(target, key) {
      if (key === '__esModule' || typeof key === 'symbol') {
        return undefined;
      }
      if (!target[key]) {
        target[key] = jest.fn((req, res) =>
          res.status(200).json({ handler: key, requiredPermission: req.requiredPermission }),
        );
      }
      return target[key];
    },
  });
});

jest.mock('~/models', () => ({ getRoleByName: jest.fn() }));
jest.mock('../actions', () => require('express').Router());
jest.mock('../tools', () => require('express').Router());

const v1 = require('~/server/controllers/agents/v1');
const { v1: router } = require('../v1');

const app = express();
app.use('/api/agents', router);

describe('GET /api/agents/:id wiring', () => {
  test('a VIEW read asks getAgent for the viewer answer, never with next', async () => {
    const res = await request(app).get('/api/agents/agent_abc');

    expect(res.status).toBe(200);
    expect(res.body.requiredPermission).toBe(PermissionBits.VIEW);
    expect(v1.getAgent).toHaveBeenCalledTimes(1);
    const [req, , expandProperties] = v1.getAgent.mock.calls[0];
    expect(req.params.id).toBe('agent_abc');
    expect(expandProperties).toBe(false);
  });

  test('the expanded read still needs EDIT and asks for the whole record', async () => {
    const res = await request(app).get('/api/agents/agent_abc/expanded');

    expect(res.status).toBe(200);
    expect(res.body.requiredPermission).toBe(PermissionBits.EDIT);
    expect(v1.getAgent).toHaveBeenCalledTimes(1);
    expect(v1.getAgent.mock.calls[0][2]).toBe(true);
  });
});
