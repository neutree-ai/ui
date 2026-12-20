import { useEffect } from "react";
import { reportUnfinishedUploads } from "@/domains/model-registry/lib/model-upload-unfinished-activity";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";

/** Lists the current workspace's unfinished uploads in the activity center;
 * renders nothing. */
export const UnfinishedUploadsActivity = () => {
  const { current } = useWorkspace();
  const workspace = isValidWorkspace(current) ? current : null;

  useEffect(() => reportUnfinishedUploads(workspace), [workspace]);

  return null;
};
