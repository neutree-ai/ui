import { ShowButton } from "@/foundation/scene/ShowButton";

/** A role's technical name, linked to its page. */
export function RoleLink({ name }: { name: string }) {
  return (
    <ShowButton recordItemId={name} meta={{}} variant="link" resource="roles">
      {name}
    </ShowButton>
  );
}
