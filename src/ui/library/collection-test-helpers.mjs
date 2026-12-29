const names = {
  kids: "Детские",
  nature: "Природа",
  architecture: "Архитектура",
  custom: "Пользовательские",
};

export async function openCollection(page, id) {
  const panel = page.locator(
    "[data-testid=library-panel][data-active=true][aria-label=Изображения]",
  );
  await panel.waitFor();
  if (
    await panel.getByRole("heading", { name: names[id], exact: true }).count()
  )
    return;
  const back = panel.getByRole("button", { name: "Назад к коллекциям" });
  if (await back.count()) await back.click();
  await panel.getByTestId("collection-" + id).click();
  await panel.getByRole("heading", { name: names[id], exact: true }).waitFor();
}
