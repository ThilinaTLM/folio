/**
 * The contract as data, for clients that cannot import TypeScript (the Rust CLI, docs/architecture/cli.md).
 * `pnpm --filter @folio/shared contract` writes it to `cli/contract.json`; `contract.test.ts` fails when that file is
 * stale. The CLI embeds the constants and tests its serde types against the JSON Schemas.
 */
import { z } from 'zod';
import * as api from './api.ts';
import { ERROR_STATUS, ErrorEnvelopeSchema } from './errors.ts';
import { ID_PREFIXES } from './ids.ts';
import { DEFAULT_CONTENT_TYPES, EXTENSION_KINDS, FILE_KINDS } from './kinds.ts';
import { DEFAULT_LIMITS } from './limits.ts';
import { MAX_NAME_LENGTH } from './names.ts';

/** Request and response shapes the CLI uses. */
const SCHEMAS = {
  MeResponse: api.MeResponseSchema,
  TreeResponse: api.TreeResponseSchema,
  FolderDto: api.FolderDtoSchema,
  FileDto: api.FileDtoSchema,
  ItemDto: api.ItemDtoSchema,
  ShareDto: api.ShareDtoSchema,
  ListSharesResponse: api.ListSharesResponseSchema,
  CreateShareBody: api.CreateShareBodySchema,
  CreateShareResponse: api.CreateShareResponseSchema,
  PatchShareBody: api.PatchShareBodySchema,
  CreateFolderBody: api.CreateFolderBodySchema,
  EnsureQuickSharesResponse: api.EnsureQuickSharesResponseSchema,
  PatchFolderBody: api.PatchFolderBodySchema,
  CreateFileQuery: api.CreateFileQuerySchema,
  PatchFileBody: api.PatchFileBodySchema,
  CopyFileBody: api.CopyFileBodySchema,
  CopyFolderBody: api.CopyFolderBodySchema,
  CopyFolderResponse: api.CopyFolderResponseSchema,
  ContentSaveResponse: api.ContentSaveResponseSchema,
  PublicShareResponse: api.PublicShareResponseSchema,
  ErrorEnvelope: ErrorEnvelopeSchema,
} as const;

export function buildContract() {
  const schemas: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    schemas[name] = z.toJSONSchema(schema as z.ZodType, { unrepresentable: 'any', io: 'output' });
  }
  return {
    $comment: 'Generated from shared/src by `pnpm --filter @folio/shared contract`. Do not edit.',
    constants: {
      API_TOKEN_PREFIX: api.API_TOKEN_PREFIX,
      SHARE_TOKEN_PREFIX: api.SHARE_TOKEN_PREFIX,
      SHARE_PATH_PREFIX: api.SHARE_PATH_PREFIX,
      CSRF_HEADER: api.CSRF_HEADER,
      TREE_REV_HEADER: api.TREE_REV_HEADER,
      MAX_NAME_LENGTH,
      QUICK_SHARES_FOLDER_NAME: api.QUICK_SHARES_FOLDER_NAME,
      QUICK_SHARE_EXPIRY_DAYS: api.QUICK_SHARE_EXPIRY_DAYS,
      ID_PREFIXES,
      FILE_KINDS,
      EXTENSION_KINDS,
      DEFAULT_CONTENT_TYPES,
      DEFAULT_LIMITS,
      ERROR_STATUS,
    },
    schemas,
  };
}

export const contractJson = () => JSON.stringify(buildContract(), null, 2) + '\n';
