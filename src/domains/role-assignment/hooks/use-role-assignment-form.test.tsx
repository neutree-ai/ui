import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { FormProvider, type UseFormReturn } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@refinedev/core", () => ({
  useSelect: ({ resource }: { resource: string }) => ({
    query: {
      data: {
        data:
          resource === "roles"
            ? [
                { metadata: { name: "model-invoker" }, spec: {} },
                {
                  metadata: { name: "team-admin" },
                  spec: { preset_key: "team-admin" },
                },
              ]
            : [],
      },
      isLoading: false,
    },
  }),
  useList: () => ({ data: { data: [] }, isLoading: false }),
  useCustom: () => ({ data: undefined, isLoading: false }),
}));

vi.mock("@/foundation/license/use-license", () => ({
  useLicense: vi.fn(),
}));

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasGlobalPermission: vi.fn(),
  useHasPermission: vi.fn(),
}));

vi.mock("@/foundation/role/WorkspaceField", () => ({
  default: React.forwardRef(() => <div data-testid="workspace-field-mock" />),
}));

import type { RoleAssignment } from "@/domains/role-assignment/types";
import {
  useHasGlobalPermission,
  useHasPermission,
} from "@/foundation/hooks/use-has-permission";
import { useLicense } from "@/foundation/license/use-license";
import { isHidden } from "@/foundation/testing/interactions";
import { refineForm } from "@/foundation/testing/refine-form";
import { useRoleAssignmentForm } from "./use-role-assignment-form";

const OrgUnitFieldMock = React.forwardRef<
  HTMLButtonElement,
  { value?: string | null; onChange?: (value: string) => void }
>(({ value, onChange }, ref) => (
  <button
    ref={ref}
    type="button"
    data-testid="org-unit-field-mock"
    onClick={() => onChange?.("rnd")}
  >
    {value}
  </button>
));

const TeamFieldMock = React.forwardRef<
  HTMLButtonElement,
  { value?: string | null; onChange?: (value: string) => void }
>(({ value, onChange }, ref) => (
  <button
    ref={ref}
    type="button"
    data-testid="team-field-mock"
    onClick={() => onChange?.("sre")}
  >
    {value}
  </button>
));

let formRef: UseFormReturn<RoleAssignment> | undefined;

function TestForm({
  action = "create",
  ...options
}: { action?: "create" | "edit" } & Pick<
  Parameters<typeof useRoleAssignmentForm>[0],
  "fromTeam" | "onCreated"
>) {
  const { form, metadataFields, specFields } = useRoleAssignmentForm({
    action,
    orgUnitField: <OrgUnitFieldMock />,
    teamField: <TeamFieldMock />,
    ...options,
  });
  formRef = form as unknown as UseFormReturn<RoleAssignment>;
  return (
    <FormProvider {...form}>
      <form
        onSubmit={form.handleSubmit((data) => form.refineCore.onFinish(data))}
      >
        {metadataFields}
        {specFields}
        <button type="submit">Save</button>
      </form>
    </FormProvider>
  );
}

const spec = () => formRef?.getValues("spec");

function scopeTrigger() {
  const trigger = screen
    .getByTestId("field-spec.global")
    .querySelector('button[role="combobox"]');
  if (!trigger) throw new Error("select trigger not found");
  return trigger as HTMLButtonElement;
}

function scopeOptions() {
  fireEvent.click(scopeTrigger());
  return screen.getAllByRole("option").map((option) => option.textContent);
}

function selectScope(label: string) {
  fireEvent.click(scopeTrigger());
  fireEvent.click(screen.getByRole("option", { name: label }));
}

function kindTrigger() {
  const trigger = screen
    .getByTestId("field-spec.subject_kind")
    .querySelector('button[role="combobox"]');
  if (!trigger) throw new Error("select trigger not found");
  return trigger as HTMLButtonElement;
}

function kindOptions() {
  fireEvent.click(kindTrigger());
  return screen.getAllByRole("option").map((option) => option.textContent);
}

function selectKind(label: string) {
  fireEvent.click(kindTrigger());
  fireEvent.click(screen.getByRole("option", { name: label }));
}

const USER = "role_assignments.subjectKinds.User";
const TEAM = "role_assignments.subjectKinds.Team";
const DEPARTMENT = "role_assignments.subjectKinds.OrgUnit";

const GLOBAL = "role_assignments.options.global";
const WORKSPACE = "role_assignments.options.workspace";
const SUBTREE = "role_assignments.options.orgUnit";
const TEAM_SCOPE = "role_assignments.options.team";

function setup({
  supportMultiWorkspace = true,
  globalGrant = true,
}: {
  supportMultiWorkspace?: boolean;
  globalGrant?: boolean;
} = {}) {
  vi.mocked(useLicense).mockReturnValue({
    supportMultiWorkspace,
  } as ReturnType<typeof useLicense>);
  vi.mocked(useHasGlobalPermission).mockReturnValue({
    allowed: globalGrant,
    isLoading: false,
  });
  vi.mocked(useHasPermission).mockReturnValue({
    allowed: true,
    isLoading: false,
  });
}

describe("useRoleAssignmentForm", () => {
  beforeEach(() => {
    formRef = undefined;
    setup();
  });

  it("refuses to create without a name", async () => {
    render(<TestForm />);
    act(() => formRef?.setValue("spec.user_id", "u-1"));

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText("common.validation.nameRequired");
    expect(refineForm.onFinish).not.toHaveBeenCalled();
  });

  describe("scope", () => {
    it("builds a global spec", async () => {
      render(<TestForm />);
      selectScope(WORKSPACE);
      selectScope(GLOBAL);

      await waitFor(() =>
        expect(spec()).toMatchObject({
          global: true,
          workspace: null,
          org_unit: null,
        }),
      );
      expect(isHidden(screen.getByTestId("field-spec.workspace"))).toBe(true);
      expect(isHidden(screen.getByTestId("field-spec.org_unit"))).toBe(true);
    });

    it("starts global whether or not the license has loaded", () => {
      setup({ supportMultiWorkspace: false });
      const { unmount } = render(<TestForm />);
      expect(spec()?.global).toBe(true);
      unmount();

      setup({ supportMultiWorkspace: true });
      render(<TestForm />);
      expect(spec()?.global).toBe(true);
      expect(scopeTrigger().textContent).toBe(GLOBAL);
    });

    it("requires a workspace for a workspace scope", async () => {
      render(<TestForm />);
      selectScope(WORKSPACE);

      let valid: boolean | undefined;
      await act(async () => {
        valid = await formRef?.trigger("spec.workspace");
      });
      expect(valid).toBe(false);

      act(() => formRef?.setValue("spec.workspace", "ws-1"));
      await act(async () => {
        valid = await formRef?.trigger("spec.workspace");
      });
      expect(valid).toBe(true);
    });

    it("builds a workspace spec", async () => {
      render(<TestForm />);
      selectScope(WORKSPACE);

      await waitFor(() =>
        expect(spec()).toMatchObject({ global: false, org_unit: null }),
      );
      expect(isHidden(screen.getByTestId("field-spec.workspace"))).toBe(false);
    });

    it("builds a subtree spec from the picked department", async () => {
      render(<TestForm />);
      selectScope(SUBTREE);

      expect(isHidden(screen.getByTestId("field-spec.org_unit"))).toBe(false);
      fireEvent.click(screen.getByTestId("org-unit-field-mock"));

      await waitFor(() =>
        expect(spec()).toMatchObject({
          global: false,
          workspace: null,
          org_unit: "rnd",
        }),
      );
    });

    it("clears the other scopes' fields when switching", async () => {
      render(<TestForm />);
      selectScope(WORKSPACE);
      act(() => formRef?.setValue("spec.workspace", "ws-1"));

      selectScope(SUBTREE);
      await waitFor(() =>
        expect(spec()).toMatchObject({
          global: false,
          workspace: null,
          org_unit: "",
        }),
      );

      fireEvent.click(screen.getByTestId("org-unit-field-mock"));
      selectScope(GLOBAL);
      await waitFor(() =>
        expect(spec()).toMatchObject({
          global: true,
          workspace: null,
          org_unit: null,
        }),
      );
    });

    it("requires a department for a subtree scope", async () => {
      render(<TestForm />);
      selectScope(SUBTREE);

      let valid: boolean | undefined;
      await act(async () => {
        valid = await formRef?.trigger("spec.org_unit");
      });
      expect(valid).toBe(false);
    });
  });

  describe("subject", () => {
    it("offers users, teams and departments to a global administrator", () => {
      render(<TestForm />);
      expect(kindOptions()).toEqual([USER, TEAM, DEPARTMENT]);
    });

    it("offers no Team to a delegated administrator", () => {
      setup({ globalGrant: false });
      render(<TestForm />);
      expect(kindOptions()).toEqual([USER, DEPARTMENT]);
    });

    it("builds a Team subject without user_id", async () => {
      render(<TestForm />);
      act(() => formRef?.setValue("spec.user_id", "u-1"));
      selectKind(TEAM);

      expect(isHidden(screen.getByTestId("field-spec.user_id"))).toBe(true);
      fireEvent.click(screen.getByTestId("team-field-mock"));
      await waitFor(() =>
        expect(spec()).toMatchObject({
          subject_kind: "Team",
          subject_name: "sre",
          user_id: null,
        }),
      );
    });

    it("builds a department subject with the department picker", async () => {
      render(<TestForm />);
      selectKind(DEPARTMENT);

      let valid: boolean | undefined;
      await act(async () => {
        valid = await formRef?.trigger("spec.subject_name");
      });
      expect(valid).toBe(false);

      const field = screen.getByTestId("field-spec.subject_name");
      fireEvent.click(
        field.querySelector('[data-testid="org-unit-field-mock"]') as Element,
      );
      await waitFor(() =>
        expect(spec()).toMatchObject({
          subject_kind: "OrgUnit",
          subject_name: "rnd",
          user_id: null,
        }),
      );
    });

    it("clears the group when switching back to a user", async () => {
      render(<TestForm />);
      selectKind(TEAM);
      fireEvent.click(screen.getByTestId("team-field-mock"));
      selectKind(USER);

      await waitFor(() =>
        expect(spec()).toMatchObject({
          subject_kind: "User",
          subject_name: null,
          user_id: "",
        }),
      );
      expect(screen.queryByTestId("field-spec.subject_name")).toBeNull();
    });
  });

  describe("payloads", () => {
    const makeAssignment = (
      overrides: Partial<RoleAssignment["spec"]> = {},
    ): RoleAssignment => ({
      id: 7,
      api_version: "v1",
      kind: "RoleAssignment",
      metadata: { name: "policy" } as RoleAssignment["metadata"],
      spec: {
        user_id: "u-1",
        role: "viewer",
        global: true,
        workspace: null,
        org_unit: null,
        subject_kind: "User",
        subject_name: null,
        ...overrides,
      },
    });

    it.each([
      { name: "policy", role: "viewer" },
      { name: "policy", role: "" },
    ])(
      "sends create name=$name and role=$role unchanged",
      async ({ name, role }) => {
        render(<TestForm />);
        act(() => {
          formRef?.setValue("spec.user_id", "u-1");
          formRef?.setValue("metadata.name", name);
          formRef?.setValue("spec.role", role);
        });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() =>
          expect(refineForm.onFinish).toHaveBeenCalledWith({
            api_version: "v1",
            kind: "RoleAssignment",
            metadata: { name },
            spec: {
              user_id: "u-1",
              workspace: "",
              global: true,
              role,
              org_unit: null,
              subject_kind: "User",
              subject_name: null,
            },
          }),
        );
      },
    );

    it.each([
      { label: "global user", fields: {} },
      { label: "workspace user", fields: { global: false, workspace: "ws" } },
      { label: "subtree user", fields: { global: false, org_unit: "rnd" } },
      { label: "Team scope", fields: { global: false, team: "sre" } },
      {
        label: "Team subject",
        fields: { user_id: null, subject_kind: "Team", subject_name: "sre" },
      },
      {
        label: "department subject",
        fields: { user_id: null, subject_kind: "OrgUnit", subject_name: "rnd" },
      },
      {
        label: "legacy user",
        fields: { subject_kind: null, subject_name: null },
      },
    ] satisfies { label: string; fields: Partial<RoleAssignment["spec"]> }[])(
      "reopens $label and sends the loaded record unchanged",
      async ({ fields }) => {
        const record = makeAssignment(fields);
        render(<TestForm action="edit" />);
        // refine fills only the fields present in the defaults.
        expect(spec()).toHaveProperty("org_unit", null);
        act(() => formRef?.reset(record));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() =>
          expect(refineForm.onFinish).toHaveBeenCalledWith(record),
        );
      },
    );

    it("sends a Team subject and scope, then clears both on switching", async () => {
      render(<TestForm />);
      act(() => formRef?.setValue("metadata.name", "policy"));
      selectKind(TEAM);
      fireEvent.click(screen.getByTestId("team-field-mock"));
      selectScope(TEAM_SCOPE);
      act(() => formRef?.setValue("spec.team", "ml"));
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(refineForm.onFinish).toHaveBeenCalledTimes(1));
      expect(refineForm.onFinish.mock.calls[0][0].spec).toEqual({
        user_id: null,
        role: "",
        global: false,
        workspace: null,
        org_unit: null,
        team: "ml",
        subject_kind: "Team",
        subject_name: "sre",
      });
      selectKind(USER);
      selectScope(GLOBAL);
      act(() => formRef?.setValue("spec.user_id", "u-2"));
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(refineForm.onFinish).toHaveBeenCalledTimes(2));
      expect(refineForm.onFinish.mock.calls[1][0].spec).toEqual({
        user_id: "u-2",
        role: "",
        global: true,
        workspace: null,
        org_unit: null,
        team: null,
        subject_kind: "User",
        subject_name: null,
      });
    });
  });

  describe("from a Team", () => {
    const pickRole = (role: string) => {
      const trigger = screen
        .getByTestId("field-spec.role")
        .querySelector('button[role="combobox"]');
      if (!trigger) throw new Error("role trigger not found");
      fireEvent.click(trigger);
      fireEvent.click(screen.getByRole("option", { name: role }));
    };

    it("presets the Team as subject and starts global", () => {
      render(<TestForm fromTeam="ml" />);
      expect(kindTrigger().textContent).toBe(TEAM);
      expect(spec()?.subject_name).toBe("ml");
      expect(scopeTrigger().textContent).toBe(GLOBAL);
    });

    it("scopes a team-admin role to the Team and any other role globally", () => {
      render(<TestForm fromTeam="ml" />);
      pickRole("team-admin");
      expect(scopeTrigger().textContent).toBe(TEAM_SCOPE);
      expect(spec()?.team).toBe("ml");

      pickRole("model-invoker");
      expect(scopeTrigger().textContent).toBe(GLOBAL);
      expect(spec()?.role).toBe("model-invoker");
    });

    it("leaves a scope the user picked", () => {
      render(<TestForm fromTeam="ml" />);
      selectScope(WORKSPACE);
      pickRole("team-admin");
      expect(scopeTrigger().textContent).toBe(WORKSPACE);
    });
  });

  it("hands a create to onCreated instead of redirecting", () => {
    const onCreated = vi.fn();
    render(<TestForm onCreated={onCreated} />);
    const core = refineForm.options?.refineCoreProps as {
      redirect?: false;
      onMutationSuccess?: () => void;
    };
    core.onMutationSuccess?.();
    expect(core.redirect).toBe(false);
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  describe("available scopes", () => {
    it("offers every scope, the Team one included, to a global administrator", () => {
      render(<TestForm />);
      expect(scopeOptions()).toEqual([GLOBAL, WORKSPACE, SUBTREE, TEAM_SCOPE]);
    });

    it("offers the subtree scope without multi-workspace", () => {
      setup({ supportMultiWorkspace: false });
      render(<TestForm />);

      expect(spec()?.global).toBe(true);
      expect(scopeOptions()).toEqual([GLOBAL, SUBTREE, TEAM_SCOPE]);
    });

    it("gives a delegated administrator only the subtree scope, preselected", async () => {
      setup({ globalGrant: false });
      render(<TestForm />);

      await waitFor(() => expect(scopeTrigger().textContent).toBe(SUBTREE));
      expect(spec()).toMatchObject({
        global: false,
        workspace: null,
        org_unit: "",
      });
      expect(scopeTrigger().disabled).toBe(true);
    });
  });
});
