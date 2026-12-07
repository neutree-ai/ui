import { useList, useShow } from "@refinedev/core";
import { useTranslation } from "react-i18next";
import { ApiKeyLimitsCard } from "@/domains/api-key/components/ApiKeyLimitsCard";
import { ApiKeyPerformanceCard } from "@/domains/api-key/components/ApiKeyPerformanceCard";
import {
  ApiKeyRotateAction,
  ApiKeyRotateProvider,
} from "@/domains/api-key/components/ApiKeyRotateAction";
import { useApiKeyProjects } from "@/domains/api-key/hooks/use-api-key-projects";
import { projectNameById } from "@/domains/api-key/lib/api-key-display-project";
import { apiKeyShowContext } from "@/domains/api-key/lib/api-key-display-show";
import { apiKeyHeaderFields } from "@/domains/api-key/lib/detail-fields";
import type { ApiKey } from "@/domains/api-key/types";
import { ApiKeyGroupPolicyHint } from "@/domains/group-policy/components/ApiKeyGroupPolicyHint";
import { userModelAccessHref } from "@/domains/group-policy/components/UserGroupModelAccess";
import { ServiceAccountLabel } from "@/domains/service-account/components/ServiceAccountLabel";
import { displayName } from "@/foundation/role/display-name";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { ShowPage } from "@/foundation/scene/ShowPage";
import type { Metadata } from "@/foundation/types/basic-types";

export const ApiKeysShow = () => {
  const { t } = useTranslation();
  const {
    query: { data, isLoading, refetch },
  } = useShow();
  const record = data?.data as ApiKey | undefined;
  const context = apiKeyShowContext(record);
  const {
    data: projects,
    isLoading: isProjectLoading,
    error: projectError,
  } = useApiKeyProjects(context.projectsWorkspace);
  // Readable only to whoever may read the owner: no profile, no link.
  const { data: owners } = useList<{ metadata: Metadata }>({
    resource: "user_profiles",
    filters: [{ field: "id", operator: "eq", value: context.userId }],
    queryOptions: { enabled: !!context.userId },
  });
  const ownerProfile = owners?.data?.[0]?.metadata?.name;

  if (isLoading) {
    return <div>{t("api_keys.messages.loading")}</div>;
  }

  if (!record) {
    return <div>{t("api_keys.messages.notFound")}</div>;
  }

  return (
    <ApiKeyRotateProvider>
      <div className="w-full h-full">
        <ShowPage
          record={record}
          canEdit={false}
          showCurrentBreadcrumb={false}
          extraActions={() =>
            record.id && <ApiKeyRotateAction apiKeyId={String(record.id)} />
          }
        >
          <ShowPage.ObjectHeader
            title={displayName(record.metadata)}
            description={
              <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
                <DetailFields
                  inline
                  fields={apiKeyHeaderFields(
                    record,
                    {
                      name: projectNameById(projects, context.projectId),
                      isLoading: isProjectLoading,
                      error: projectError,
                    },
                    (id) => <ServiceAccountLabel id={id} />,
                  )}
                  record={record}
                />
                <MetadataTimestampMeta metadata={record.metadata} />
              </span>
            }
          />
          {record.id && (
            <div className="mt-4 space-y-3">
              <ApiKeyPerformanceCard
                apiKeyId={String(record.id)}
                workspace={context.workspace}
              />
              {context.policyOwnerId && context.workspace && (
                <ApiKeyGroupPolicyHint
                  ownerId={context.policyOwnerId}
                  workspace={context.workspace}
                  profileHref={
                    ownerProfile
                      ? userModelAccessHref(ownerProfile, context.workspace)
                      : undefined
                  }
                />
              )}
              <ApiKeyLimitsCard
                apiKeyId={String(record.id)}
                workspace={context.workspace}
                projectId={context.projectId}
                displayName={displayName(record.metadata)}
                description={context.description}
                serviceAccountId={context.applicationId}
                onSaved={refetch}
              />
            </div>
          )}
        </ShowPage>
      </div>
    </ApiKeyRotateProvider>
  );
};
