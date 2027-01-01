import { useSelect } from "@refinedev/core";
import { type ReactElement, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { SUBJECT_KIND_KEYS } from "@/domains/role-assignment/components/RoleAssignmentSubjectLabel";
import { roleAssignmentErrorMessage } from "@/domains/role-assignment/lib/role-assignment-errors";
import {
  isTeamAdminRole,
  roleOptions,
  scopeNameError,
  scopeWrites,
  subjectNameError,
  userIdError,
  workspaceError,
} from "@/domains/role-assignment/lib/role-assignment-form";
import {
  availableScopes,
  type RoleAssignmentScope,
  scopeOf,
} from "@/domains/role-assignment/lib/scope";
import {
  availableSubjectKinds,
  subjectFields,
  subjectKindOf,
} from "@/domains/role-assignment/lib/subject";
import {
  teamPolicyPrefill,
  teamPolicyScopeWrites,
} from "@/domains/role-assignment/lib/team-policy";
import type {
  RoleAssignment,
  RoleAssignmentSpec,
  RoleAssignmentSubjectKind,
} from "@/domains/role-assignment/types";
import {
  useHasGlobalPermission,
  useHasPermission,
} from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { useLicense } from "@/foundation/license/use-license";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { FormSelect } from "@/foundation/role/FormSelect";
import { profileOptionLabel } from "@/foundation/role/user-identity";
import { requiredText } from "@/foundation/role/validate";
import WorkspaceField from "@/foundation/role/WorkspaceField";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { useResourceForm } from "@/foundation/scene/use-resource-form";
import type { Metadata } from "@/foundation/types/basic-types";

const SCOPE_OPTION_KEYS: Record<RoleAssignmentScope, string> = {
  global: "role_assignments.options.global",
  workspace: "role_assignments.options.workspace",
  org_unit: "role_assignments.options.orgUnit",
  team: "role_assignments.options.team",
};

export const useRoleAssignmentForm = ({
  action,
  orgUnitField,
  teamField,
  fromTeam,
  onCreated,
}: {
  action: "create" | "edit";
  /** The department picker, from the organization domain. */
  orgUnitField: ReactElement;
  /** The Team picker, from the organization domain. */
  teamField: ReactElement;
  /**
   * On create, the Team the policy is started from: preset as the subject,
   * and the scope follows the picked role (`teamPolicyScopeWrites`) until the
   * user picks a scope.
   */
  fromTeam?: string;
  /** Replaces the redirect to the list after a create. */
  onCreated?: () => void;
}) => {
  const { t } = useTranslation();
  const { supportMultiWorkspace } = useLicense();
  const permission = `role_assignment:${action === "edit" ? "update" : "create"}`;
  const { allowed: globalAllowed } = useHasGlobalPermission(permission);
  const { allowed: anyScopeAllowed } = useHasPermission(permission);
  const delegated = globalAllowed === false && anyScopeAllowed === true;
  const { allowed: canReadTeams } = useHasGlobalPermission("team:read");

  const form = useResourceForm<RoleAssignment>({
    mode: "all",
    defaultValues: {
      api_version: "v1",
      kind: "RoleAssignment",
      metadata: {
        name: "",
      },
      spec: {
        user_id: "",
        workspace: "",
        // Not derived from the license: it loads after the first render, so a
        // license-based default differs between the first and later opens.
        global: true,
        role: "",
        org_unit: null,
        subject_kind: "User",
        subject_name: null,
        ...teamPolicyPrefill(action === "create" ? fromTeam : undefined),
      },
    },
    refineCoreProps: {
      ...(action === "create" &&
        onCreated && { redirect: false, onMutationSuccess: onCreated }),
      errorNotification: (error) => {
        const description = roleAssignmentErrorMessage(t, error);
        return description
          ? {
              type: "error",
              message: t("role_assignments.errors.saveFailed"),
              description,
            }
          : undefined;
      },
    },
    warnWhenUnsavedChanges: true,
  });

  const isEdit = action === "edit";

  const spec = form.watch("spec");
  const scope = scopeOf(spec);
  const isGlobalAdmin = globalAllowed === true;
  const subjectKind = subjectKindOf(spec);
  const scopes = availableScopes({
    supportMultiWorkspace,
    delegated,
    canScopeTeam: isGlobalAdmin,
  });
  // An existing Team-scoped assignment keeps its scope on the list.
  if (!scopes.includes(scope)) scopes.push(scope);

  const subjectKinds = availableSubjectKinds({
    delegated,
    canReadTeams: canReadTeams === true,
  });
  // An existing assignment keeps its kind on the list, e.g. a Team one
  // opened by someone who cannot list teams.
  if (!subjectKinds.includes(subjectKind)) subjectKinds.push(subjectKind);

  const groupField =
    subjectKind === "Team"
      ? teamField
      : subjectKind === "OrgUnit"
        ? orgUnitField
        : undefined;

  // Each field is written on its own path, in order, so its mounted
  // controller sees the change.
  const writeSpec = (fields: Partial<RoleAssignmentSpec>) => {
    for (const [key, value] of Object.entries(fields)) {
      form.setValue(`spec.${key as keyof RoleAssignmentSpec}`, value as never, {
        shouldDirty: true,
      });
    }
  };
  // All three subject fields are written: a composite PATCH nulls the ones
  // it leaves out.
  const setSubjectKind = (next: RoleAssignmentSubjectKind) =>
    writeSpec(subjectFields(next, form.getValues("spec")));
  const setScope = (next: RoleAssignmentScope) =>
    writeSpec(scopeWrites(next, form.getValues("spec")));
  const check = (key: string | undefined) => (key ? t(key) : true);

  // A delegated administrator can grant subtree assignments only, so a new
  // one starts there. The permission check resolves after the defaults.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the permission resolves.
  useEffect(() => {
    if (
      delegated &&
      !isEdit &&
      scopeOf(form.getValues("spec")) !== "org_unit"
    ) {
      setScope("org_unit");
    }
  }, [delegated, isEdit]);

  const users = useSelect<{ id: number; metadata: Metadata }>({
    resource: "user_profiles",
  });

  const roles = useSelect<{
    id: number;
    metadata: Metadata;
    spec?: { preset_key?: string | null };
  }>({
    resource: "roles",
  });
  const roleList = roles.query.data?.data || [];
  const roleChoices = roleOptions(roleList, {
    isGlobalAdmin,
    currentRole: spec.role,
  });

  // A policy started from a Team takes its scope from the role, until the
  // user picks a scope. A delegated administrator keeps the subtree scope.
  const scopePicked = useRef(false);
  const followTeam = !isEdit && !delegated ? fromTeam : undefined;
  const pickRole = (role: string) => {
    writeSpec({ role });
    if (!followTeam || scopePicked.current) return;
    writeSpec(
      teamPolicyScopeWrites(
        followTeam,
        isTeamAdminRole(roleList, role),
        form.getValues("spec"),
      ),
    );
  };

  return {
    form,
    metadataFields: (
      <FormCardGrid title={t("common.sections.basicInformation")}>
        <FormFieldGroup
          {...form}
          name="metadata.name"
          label={t("common.fields.name")}
          rules={{
            validate: requiredText(t("common.validation.nameRequired")),
          }}
        >
          <Input
            placeholder={t("role_assignments.placeholders.policyName")}
            disabled={isEdit}
          />
        </FormFieldGroup>
      </FormCardGrid>
    ),
    specFields: (
      <FormCardGrid title={t("role_assignments.fields.policy")}>
        <FormFieldGroup
          {...form}
          name="spec.subject_kind"
          label={t("role_assignments.fields.subjectKind")}
        >
          <FormSelect
            disabled={subjectKinds.length < 2}
            value={subjectKind}
            options={subjectKinds.map((value) => ({
              label: t(SUBJECT_KIND_KEYS[value]),
              value,
            }))}
            onChange={(value) => {
              const next = subjectKinds.find((item) => item === value);
              if (next) setSubjectKind(next);
            }}
          />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="spec.user_id"
          label={t("common.fields.user")}
          className={subjectKind === "User" ? "" : "hidden"}
          rules={{
            validate: (value) =>
              check(userIdError(form.getValues("spec"), value)),
          }}
        >
          <FormCombobox
            placeholder={t("role_assignments.placeholders.selectUser")}
            disabled={users.query.isLoading}
            options={(users.query.data?.data || []).map((e) => ({
              label: profileOptionLabel(e.metadata),
              value: e.id,
            }))}
          />
        </FormFieldGroup>
        {groupField && (
          <FormFieldGroup
            {...form}
            // Remounts the picker when the kind changes: Team and department
            // share spec.subject_name.
            key={subjectKind}
            name="spec.subject_name"
            label={
              subjectKind === "Team"
                ? t("role_assignments.subjectKinds.Team")
                : t("organization.fields.department")
            }
            rules={{
              validate: (value) => check(subjectNameError(subjectKind, value)),
            }}
          >
            {groupField}
          </FormFieldGroup>
        )}
        <FormFieldGroup
          {...form}
          name="spec.role"
          label={t("common.fields.role")}
        >
          <FormCombobox
            placeholder={t("role_assignments.placeholders.selectRole")}
            disabled={roles.query.isLoading}
            options={roleChoices}
            onChange={(value) => pickRole(String(value))}
          />
        </FormFieldGroup>
        <div />
        <FormFieldGroup
          {...form}
          name="spec.global"
          label={t("role_assignments.fields.policyScope")}
          description={t("role_assignments.descriptions.policyScope")}
        >
          <FormSelect
            disabled={scopes.length < 2}
            value={scope}
            options={scopes.map((value) => ({
              label: t(SCOPE_OPTION_KEYS[value]),
              value,
            }))}
            onChange={(value) => {
              // Radix reports "" when the value leaves the options.
              const next = scopes.find((item) => item === value);
              if (!next) return;
              scopePicked.current = true;
              setScope(next);
            }}
          />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="spec.workspace"
          label={t("common.fields.workspace")}
          className={scope === "workspace" ? "" : "hidden"}
          rules={{
            validate: (value) =>
              check(workspaceError(form.getValues("spec"), value)),
          }}
        >
          <WorkspaceField />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="spec.org_unit"
          label={t("role_assignments.fields.subtreeRoot")}
          className={scope === "org_unit" ? "" : "hidden"}
          rules={{
            validate: (value) => check(scopeNameError("org_unit", value)),
          }}
        >
          {orgUnitField}
        </FormFieldGroup>
        {scope === "team" && (
          <FormFieldGroup
            {...form}
            name="spec.team"
            label={t("role_assignments.fields.scopeTeam")}
            description={t("role_assignments.descriptions.scopeTeam")}
            rules={{
              validate: (value) => check(scopeNameError("team", value)),
            }}
          >
            {teamField}
          </FormFieldGroup>
        )}
      </FormCardGrid>
    ),
  };
};
