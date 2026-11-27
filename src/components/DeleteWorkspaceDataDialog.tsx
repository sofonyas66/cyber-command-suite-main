import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/errors";

interface DeleteWorkspaceDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceName: string;
  workspaceId: string;
}

export default function DeleteWorkspaceDataDialog({
  open,
  onOpenChange,
  workspaceName,
  workspaceId,
}: DeleteWorkspaceDataDialogProps) {
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.rpc("delete_workspace_data", {
        _workspace_id: workspaceId,
      });
      if (error) throw error;
      toast.success(`All data deleted from workspace "${workspaceName}"`);
      onOpenChange(false);
      setInputValue("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const canConfirm = workspaceName.length > 0 && inputValue === workspaceName && !loading;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete All Data</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-sm text-muted-foreground space-y-2">
              <p>
                This will permanently delete all content from the workspace
                "{workspaceName}". This includes assets, networks,
                vulnerabilities, incidents, tasks, detection rules, integrations,
                and all other workspace data.
              </p>
              <p className="font-medium">
                To confirm, type the workspace name:{" "}
                <span className="font-mono bg-muted px-1 rounded">{workspaceName}</span>
              </p>
              <Label htmlFor="confirmation-input" className="text-xs">
                Type the workspace name to confirm
              </Label>
              <Input
                id="confirmation-input"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={workspaceName}
                disabled={loading}
              />
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading} onClick={() => setInputValue("")}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              if (canConfirm) handleConfirm();
            }}
            disabled={!canConfirm}
            className={
              canConfirm
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }
          >
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Delete All Data
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}