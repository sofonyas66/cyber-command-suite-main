import { useState } from "react";
import Papa from "papaparse";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface AssetImportWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImportComplete?: () => void;
}

type WizardStep = "upload" | "mapping" | "preview" | "import";

export default function AssetImportWizard({
  open,
  onOpenChange,
  onImportComplete,
}: AssetImportWizardProps) {
  const [step, setStep] = useState<WizardStep>("upload");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      delimiter: "",
      complete: (results) => {
        setHeaders(results.meta.fields || []);
        setRows(results.data || []);
        setStep("mapping");
      },
    });
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStep("upload");
      setHeaders([]);
      setRows([]);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import Assets</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
          <span className={step === "upload" ? "font-medium text-foreground" : ""}>1. Upload</span>
          <span>→</span>
          <span className={step === "mapping" ? "font-medium text-foreground" : ""}>2. Mapping</span>
          <span>→</span>
          <span className={step === "preview" ? "font-medium text-foreground" : ""}>3. Preview</span>
          <span>→</span>
          <span className={step === "import" ? "font-medium text-foreground" : ""}>4. Import</span>
        </div>

        {step === "upload" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Select a CSV file of assets to import.</p>
            <input type="file" accept=".csv" onChange={handleFileChange} />
          </div>
        )}

        {step === "mapping" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Detected columns:</p>
            <ul className="list-disc list-inside text-sm">
              {headers.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            <div className="flex justify-end">
              <Button onClick={() => setStep("preview")}>Next</Button>
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {rows.length} row{rows.length === 1 ? "" : "s"} parsed.
            </p>
            <div className="flex justify-end">
              <Button onClick={() => setStep("import")}>Confirm Import</Button>
            </div>
          </div>
        )}

        {step === "import" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Importing... (not yet implemented)</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}