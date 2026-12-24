import { fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { QuickProteinForm } from './QuickProteinForm';

/** The quick-add protein sheet's content (spec §13). */
async function renderForm() {
  const onSubmit = jest.fn();
  await render(
    <ThemeProvider>
      <QuickProteinForm initialSlot="lunch" onSubmit={onSubmit} />
    </ThemeProvider>,
  );
  return onSubmit;
}

const press = (label: string) => fireEvent.press(screen.getByLabelText(label));
const more = strings.a11y.increase(strings.fuel.quickGrams);
const less = strings.a11y.decrease(strings.fuel.quickGrams);

describe('QuickProteinForm', () => {
  it('adds 20 g to the given slot by default', async () => {
    const onSubmit = await renderForm();
    await press(strings.fuel.add);
    expect(onSubmit).toHaveBeenCalledWith({ proteinG: 20, label: null, mealSlot: 'lunch' });
  });

  it('steps grams, keeps a trimmed label and the picked slot', async () => {
    const onSubmit = await renderForm();
    await press(more);
    await press(more);
    await press(less);
    await fireEvent.changeText(screen.getByLabelText(strings.fuel.quickLabel), '  canteen thali ');
    await press(`${strings.fuel.slot}: ${strings.fuel.slots.lunch}`);
    await press(strings.fuel.slots.dinner);
    await press(strings.fuel.add);
    expect(onSubmit).toHaveBeenCalledWith({
      proteinG: 21,
      label: 'canteen thali',
      mealSlot: 'dinner',
    });
  });

  it('never goes below 1 g', async () => {
    const onSubmit = await renderForm();
    for (let i = 0; i < 25; i++) await press(less);
    await press(strings.fuel.add);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ proteinG: 1 }));
  });
});
