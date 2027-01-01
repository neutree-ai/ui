import { type DataProvider, Refine } from "@refinedev/core";
import routerProvider from "@refinedev/react-router";
import { QueryClient } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PageReloadProvider } from "./page-reload";
import { ResourceForm } from "./ResourceForm";
import { useResourceForm } from "./use-resource-form";

// The behavior under test is how the form reacts to Refine's own query, so
// this file runs on the real useForm.
vi.unmock("@refinedev/react-hook-form");

const makeThing = (name: string, url: string, phase = "Ready") => ({
  id: 1,
  metadata: { name },
  spec: { url },
  status: { phase },
});

let stored: Record<string, ReturnType<typeof makeThing>>;
let client: QueryClient;
const update = vi.fn();
const dataProvider = {
  getOne: async ({ meta }: { meta: { workspace: string } }) => ({
    data: stored[meta.workspace],
  }),
  update,
  getList: vi.fn(),
  getApiUrl: () => "",
} as unknown as DataProvider;

function EditPage() {
  const { workspace, id } = useParams();
  const navigate = useNavigate();
  const form = useResourceForm({
    defaultValues: { metadata: { name: "" }, spec: { url: "" } },
    refineCoreProps: {
      resource: "things",
      action: "edit",
      id,
      meta: { workspace },
      redirect: false,
      successNotification: false,
    },
  });
  return (
    <ResourceForm {...form} hideCancel>
      <input aria-label="url" {...form.register("spec.url")} />
      <button type="button" onClick={() => navigate("/b/things/edit/same")}>
        other workspace
      </button>
    </ResourceForm>
  );
}

const app = () => (
  <MemoryRouter initialEntries={["/a/things/edit/same"]}>
    <Refine
      dataProvider={dataProvider}
      routerProvider={routerProvider}
      resources={[{ name: "things", edit: "/:workspace/things/edit/:id" }]}
      options={{ disableTelemetry: true, reactQuery: { clientConfig: client } }}
    >
      <PageReloadProvider>
        <Routes>
          <Route path="/:workspace/things/edit/:id" element={<EditPage />} />
        </Routes>
      </PageReloadProvider>
    </Refine>
  </MemoryRouter>
);

const url = () => screen.getByLabelText("url") as HTMLInputElement;
const showsUrl = (value: string) =>
  waitFor(() => expect(url().value).toBe(value));
const type = (value: string) => fireEvent.change(url(), { target: { value } });
const notice = () => screen.queryByText("components.recordUpdated.title");
// react-query tells the page about new data a timer after the fetch resolves.
const refetch = () =>
  act(async () => {
    await client.refetchQueries();
    await new Promise((resolve) => setTimeout(resolve));
  });

beforeEach(() => {
  client = new QueryClient();
  stored = { a: makeThing("a", "opened"), b: makeThing("b", "other") };
  update.mockReset();
});

describe("useResourceForm on an edit page", () => {
  it("keeps what the user typed, reports a changed record, and starts over on Reload", async () => {
    render(app());
    await showsUrl("opened");
    type("mine");

    stored.a = makeThing("a", "opened", "Failed");
    await refetch();
    expect(url().value).toBe("mine");
    expect(notice()).toBeNull();

    stored.a = makeThing("a", "theirs");
    await refetch();
    expect(url().value).toBe("mine");
    await waitFor(() => expect(notice()).not.toBeNull());

    fireEvent.click(screen.getByText("components.recordUpdated.reload"));
    await showsUrl("theirs");
    expect(notice()).toBeNull();
  });

  it("does not report the change its own save made", async () => {
    update.mockImplementation(async () => {
      stored.a = makeThing("a", "mine");
      return { data: stored.a };
    });
    render(app());
    await showsUrl("opened");
    type("mine");

    await act(async () => fireEvent.submit(screen.getByTestId("form")));
    await refetch();

    expect(update).toHaveBeenCalledOnce();
    expect(notice()).toBeNull();
  });

  it("starts over for a record of the same name in another workspace", async () => {
    render(app());
    await showsUrl("opened");
    type("mine");

    fireEvent.click(screen.getByText("other workspace"));

    await showsUrl("other");
  });
});
