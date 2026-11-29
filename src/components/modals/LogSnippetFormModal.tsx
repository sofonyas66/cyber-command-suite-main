import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import { getErrorMessage } from "@/lib/errors";
import type { Database } from "@/integrations/supabase/types";

interface LogSnippetFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
  defaultType: "query" | "snippet";
  logSnippet?: Database["public"]["Tables"]["log_snippets"]["Row"] | null;
}

interface LogSnippetFormState {
  type: "query" | "snippet";
  title: string;
  description: string;
  log_source: string;
  tags: string;
  query: string;
  content: string;
}

export default function LogSnippetFormModal({
  open,
  onOpenChange,
  onSaved,
  defaultType,
  logSnippet = null,
}: LogSnippetFormModalProps) {
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const isEditMode = !!logSnippet;
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<LogSnippetFormState>({
    type: defaultType,
    title: "",
    description: "",
    log_source: "",
    tags: "",
    query: "",
    content: "",
  });

  // Pre-fill form when editing, or reset to defaults when creating
  useEffect(() => {
    if (!open) return;

    if (logSnippet) {
      // Edit mode: pre-fill from existing log snippet
      const detectedType = logSnippet.query ? "query" : "snippet";
      setForm({
        type: detectedType,
        title: logSnippet.title || "",
        description: logSnippet.description || "",
        log_source: logSnippet.log_source || "",
        tags: Array.isArray(logSnippet.tags) ? logSnippet.tags.join(", ") : (logSnippet.tags || ""),
        query: logSnippet.query || "",
        content: logSnippet.content || "",
      });
    } else {
      // Create mode: reset to defaults
      setForm({
        type: defaultType,
        title: "",
        description: "",
        log_source: "",
        tags: "",
        query: "",
        content: "",
      });
    }
  }, [open, logSnippet, defaultType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Sign in to create log snippets");
      return;
    }
    if (!activeWorkspace?.id) {
      toast.error("No workspace selected");
      return;
    }
    if (form.type === "query" && !form.query.trim()) {
      toast.error("Query is required for Saved Query type");
      return;
    }
    if (form.type === "snippet" && !form.content.trim()) {
      toast.error("Content is required for Log Snippet type");
      return;
    }
    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }
    setLoading(true);
    try {
      if (isEditMode && logSnippet) {
        // Edit mode: update existing log snippet
        const editPayload: Database["public"]["Tables"]["log_snippets"]["Update"] = {
          title: form.title,
          description: form.description || null,
          log_source: form.log_source || null,
          tags: form.tags
            ? form.tags
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        };
        // Set query or content based on form.type (the other stays null)
        if (form.type === "query") {
          editPayload.query = form.query;
          editPayload.content = null;
        } else {
          editPayload.query = null;
          editPayload.content = form.content;
        }

        const { data, error } = await supabase
          .from("log_snippets")
          .update(editPayload)
          .eq("id", logSnippet.id)
          .select()
          .single();
        if (error) throw error;
        if (!data) throw new Error("Update returned no row");
        toast.success(form.type === "query" ? "Query updated" : "Snippet updated");
        onOpenChange(false);
        onSaved?.();
      } else {
        // Create mode: insert new log snippet
        const payload: Database["public"]["Tables"]["log_snippets"]["Insert"] = {
          user_id: user.id,
          workspace_id: activeWorkspace.id,
          title: form.title,
          description: form.description || null,
          log_source: form.log_source || null,
          tags: form.tags
            ? form.tags
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        };
        if (form.type === "query") {
          payload.query = form.query;
          payload.content = null;
        } else {
          payload.query = null;
          payload.content = form.content;
        }

        const { data, error } = await supabase
          .from("log_snippets")
          .insert([payload])
          .select()
          .single();
        if (error) throw error;
        if (!data) throw new Error("Insert returned no row");
        toast.success(form.type === "query" ? "Query saved" : "Snippet saved");
        onOpenChange(false);
        setForm({
          type: defaultType,
          title: "",
          description: "",
          log_source: "",
          tags: "",
          query: "",
          content: "",
        });
        onSaved?.();
      }
    } catch (err) {
      console.error(isEditMode ? "Update log snippet failed" : "Create log snippet failed", err);
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditMode ? "Edit Log Snippet" : "Create Log Snippet"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <Tabs value={form.type} onValueChange={(v) => setForm({ ...form, type: v as "query" | "snippet" })} className="w-full">
            {!isEditMode && (
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="query" type="button">Saved Query</TabsTrigger>
                <TabsTrigger value="snippet" type="button">Log Snippet</TabsTrigger>
              </TabsList>
            )}

            <TabsContent value="query" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Splunk search for failed logins"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="log_source">Log Source (optional)</Label>
                <Input
                  id="log_source"
                  value={form.log_source}
                  onChange={(e) => setForm({ ...form, log_source: e.target.value })}
                  placeholder="e.g., Splunk, Elastic, Sentinel"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tags">Tags (comma-separated)</Label>
                <Input
                  id="tags"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="security, auth, splunk"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="query">Query *</Label>
                <Textarea
                  id="query"
                  value={form.query}
                  onChange={(e) => setForm({ ...form, query: e.target.value })}
                  rows={6}
                  placeholder="index=main sourcetype=winlogon EventCode=4625 | stats count by src_ip"
                  required
                />
              </div>
            </TabsContent>

            <TabsContent value="snippet" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., SSH brute force log pattern"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="log_source">Log Source (optional)</Label>
                <Input
                  id="log_source"
                  value={form.log_source}
                  onChange={(e) => setForm({ ...form, log_source: e.target.value })}
                  placeholder="e.g., /var/log/auth.log, Windows Security Log"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tags">Tags (comma-separated)</Label>
                <Input
                  id="tags"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="ssh, bruteforce, linux"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="content">Content *</Label>
                <Textarea
                  id="content"
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  rows={8}
                  placeholder="Sep 15 10:32:45 server sshd[12345]: Failed password for invalid user admin from 192.168.1.100"
                  required
                />
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Saving..." : isEditMode ? "Update" : "Create"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}