import { FileStack } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { navigate } from "@/state/store"
import { EmptyState } from "./page"

/** Widok, gdy nie wczytano jeszcze żadnego raportu. */
export function NoRun() {
  return (
    <Card>
      <EmptyState icon={<FileStack className="size-5" />} title="Najpierw wczytaj raport GEO5"
        description="Ten krok korzysta z liczb odczytanych z raportu PDF. Wczytaj raport w kroku 1."
        action={<Button onClick={() => navigate("start")}>Przejdź do kroku 1. Raporty</Button>} />
    </Card>
  )
}
