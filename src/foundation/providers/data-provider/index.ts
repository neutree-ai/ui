import type { DataProvider, HttpError } from "@refinedev/core";
import { type PostgrestClient, PostgrestError } from "@supabase/postgrest-js";
import {
  ALL_WORKSPACES,
  isGlobalWorkspace,
} from "@/foundation/hooks/use-workspace";
import { cleanInternalFields } from "./utils/clean-internal-fields";
import { generateFilter } from "./utils/generate-filter";
import { handleError } from "./utils/handle-error";

type WorkspaceFilterable = {
  is(column: string, value: null): unknown;
  eq(column: string, value: string): unknown;
};

const matchWorkspace = (
  query: WorkspaceFilterable,
  workspace: string | null | undefined,
) => {
  // A global record stores no workspace; `->>` reads both an absent key and
  // a JSON null as NULL.
  if (isGlobalWorkspace(workspace)) {
    return query.is("metadata->>workspace", null);
  }
  return query.eq("metadata->workspace", JSON.stringify(workspace));
};

export const dataProvider = (
  postgrestClient: PostgrestClient<any, any, any>,
): Required<DataProvider> => {
  const _getOne: DataProvider["getOne"] = async ({ resource, id, meta }) => {
    const client = meta?.schema
      ? postgrestClient.schema(meta.schema)
      : postgrestClient;

    const query = client.from(resource).select(meta?.select ?? "*");

    if (meta?.idColumnName) {
      query.eq(meta.idColumnName as string, JSON.stringify(id));
      if (meta.workspaced) {
        matchWorkspace(query, meta.workspace);
      }
    } else {
      query.match({ id });
    }

    const { data, error } = await query;
    if (error) {
      return handleError(error);
    }

    return {
      data: (data || [])[0] as any,
    };
  };

  const _softDelete = async ({
    resource,
    id,
    meta,
  }: {
    resource: string;
    id: any;
    meta?: any;
  }) => {
    const current = await _getOne({ resource, id, meta });

    // Re-read must find the record before we stamp deletion_timestamp. If it
    // returns nothing (e.g. a caller omitted the workspace for a workspaced
    // resource), fail with a clear error instead of dereferencing undefined and
    // crashing with "Cannot read properties of undefined (reading 'metadata')".
    if (!current.data) {
      return handleError(
        new PostgrestError({
          message: `Record not found: ${resource} "${String(id)}"`,
          code: "404",
          details: "",
          hint: "",
        }),
      );
    }

    const client = meta?.schema
      ? postgrestClient.schema(meta.schema)
      : postgrestClient;

    const updatedMetadata = {
      ...current.data.metadata,
      deletion_timestamp: new Date().toISOString(),
    };

    if (meta?.forceDelete) {
      updatedMetadata.annotations = {
        ...current.data.metadata.annotations,
        "neutree.ai/force-delete": "true",
      };
    }

    const query = client.from(resource).update({
      metadata: updatedMetadata,
    });

    if (meta?.idColumnName) {
      query.eq(meta.idColumnName as string, JSON.stringify(id));
      if (meta.workspaced) {
        matchWorkspace(query, meta.workspace);
      }
    } else {
      query.match({ id });
    }

    const { data, error } = await query;
    if (error) {
      return handleError(error);
    }

    return (data || [])[0] as any;
  };

  return {
    getList: async ({ resource, pagination, filters, sorters, meta }) => {
      const { current = 1, pageSize = 10, mode = "server" } = pagination ?? {};

      const client = meta?.schema
        ? postgrestClient.schema(meta.schema)
        : postgrestClient;

      const query = client.from(resource).select(meta?.select ?? "*", {
        count: meta?.count ?? "exact",
      });

      if (mode === "server") {
        query.range((current - 1) * pageSize, current * pageSize - 1);
      }

      sorters?.forEach((item) => {
        const [foreignTable, field] = item.field.split(/\.(?=[^.]+$)/);

        if (foreignTable && field) {
          query
            .select(meta?.select ?? `*, ${foreignTable}(${field})`)
            .order(field, {
              ascending: item.order === "asc",
              foreignTable: foreignTable,
            });
        } else {
          query.order(item.field, {
            ascending: item.order === "asc",
          });
        }
      });

      filters?.forEach((item) => {
        generateFilter(item, query);
      });

      if (
        meta?.workspaced &&
        meta.workspace &&
        meta.workspace !== ALL_WORKSPACES
      ) {
        matchWorkspace(query, meta.workspace);
      }

      const { data, count, error } = await query;

      if (error) {
        return handleError(error);
      }

      return {
        data: data || [],
        total: count || 0,
      } as any;
    },

    getMany: async ({ resource, ids, meta }) => {
      const client = meta?.schema
        ? postgrestClient.schema(meta.schema)
        : postgrestClient;

      const query = client.from(resource).select(meta?.select ?? "*");

      if (meta?.idColumnName) {
        query.in(meta.idColumnName as string, ids as any);
      } else {
        query.in("id", ids);
      }

      const { data, error } = await query;

      if (error) {
        return handleError(error);
      }

      return {
        data: data || [],
      } as any;
    },

    create: async ({ resource, variables, meta }) => {
      const client = meta?.schema
        ? postgrestClient.schema(meta.schema)
        : postgrestClient;

      if (resource === "user_profiles") {
        const resp = await fetch("/api/v1/auth/admin/users", {
          method: "POST",
          body: JSON.stringify({
            email: (variables as { email: string }).email,
            password: (variables as { password: string }).password,
            username: (variables as { name: string }).name,
          }),
          headers: client.headers,
        });

        const result = await resp.json();

        if ("error" in result) {
          return handleError(
            new PostgrestError({
              message: result.error,
              code: "20001",
              details: "",
              hint: "",
            }),
          );
        }

        return {
          data: result,
        };
      }

      cleanInternalFields(variables);

      const query = client.from(resource).insert(variables);

      query.select(meta?.select ?? "*");

      const { data, error } = await query;

      if (error) {
        return handleError(error);
      }

      return {
        data: (data || [])[0] as any,
      };
    },

    createMany: async ({ resource, variables, meta }) => {
      const client = meta?.schema
        ? postgrestClient.schema(meta.schema)
        : postgrestClient;

      const query = client.from(resource).insert(variables);

      query.select(meta?.select ?? "*");

      const { data, error } = await query;

      if (error) {
        return handleError(error);
      }

      return {
        data: data as any,
      };
    },

    update: async ({ resource, id, variables, meta }) => {
      cleanInternalFields(variables);

      const client = meta?.schema
        ? postgrestClient.schema(meta.schema)
        : postgrestClient;

      const query = client.from(resource).update(variables);

      if (meta?.idColumnName) {
        query.eq(meta.idColumnName as string, JSON.stringify(id));
        if (meta.workspaced) {
          matchWorkspace(query, meta.workspace);
        }
      } else {
        query.match({ id });
      }

      query.select(meta?.select ?? "*");

      const { data, error } = await query;
      if (error) {
        return handleError(error);
      }

      return {
        data: (data || [])[0] as any,
      };
    },

    updateMany: async ({ resource, ids, variables, meta }) => {
      const response = await Promise.all(
        ids.map(async (id) => {
          const client = meta?.schema
            ? postgrestClient.schema(meta.schema)
            : postgrestClient;

          const query = client.from(resource).update(variables);

          if (meta?.idColumnName) {
            query.eq(meta.idColumnName as string, JSON.stringify(id));
            if (meta.workspaced) {
              matchWorkspace(query, meta.workspace);
            }
          } else {
            query.match({ id });
          }

          query.select(meta?.select ?? "*");

          const { data, error } = await query;
          if (error) {
            return handleError(error);
          }

          return (data || [])[0] as any;
        }),
      );

      return {
        data: response,
      };
    },

    getOne: _getOne,

    deleteOne: async ({ resource, id, meta }) => {
      const result = await _softDelete({ resource, id, meta });
      return { data: result };
    },

    deleteMany: async ({ resource, ids, meta }) => {
      const response = await Promise.all(
        ids.map((id) => _softDelete({ resource, id, meta })),
      );
      return { data: response };
    },

    getApiUrl: () => {
      return postgrestClient.url;
    },

    custom: async ({ url, method, payload, meta }) => {
      return fetch(`${postgrestClient.url}${url}`, {
        // fetch upper-cases only the standard methods; a lowercase "patch" is
        // sent as is and rejected.
        method: method.toUpperCase(),
        body: payload ? JSON.stringify(payload) : undefined,
        headers: {
          "Content-Type": "application/json",
          ...postgrestClient.headers,
          ...meta?.headers,
        },
      })
        .then(async (res) => {
          if (!res.ok) {
            const errorText = await res.text();
            try {
              const errorData = JSON.parse(errorText);
              if ("code" in errorData && "message" in errorData) {
                // postgrest error format
                return handleError(errorData);
              }
            } catch {}

            const error = new Error(
              `Error: ${res.status} ${res.statusText} ${res.url} ${errorText}`,
            ) as unknown as HttpError;
            error.statusCode = res.status;
            throw error;
          }

          if (meta?.headers?.["Content-Type"] === "text/plain") {
            return res.text();
          }
          const responseText = await res.text();
          return responseText ? JSON.parse(responseText) : null;
        })
        .then((data) => {
          return {
            data,
          };
        });
    },
  };
};
