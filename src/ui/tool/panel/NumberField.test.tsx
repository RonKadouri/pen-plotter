// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { NumberField } from './NumberField'

interface HarnessProps {
  readonly first?: number
  readonly onChange?: (value: number) => void
  readonly step?: number
  readonly isAppliedOnLeave?: boolean
}

/** Keeps the value, as the panel does. */
function Harness({ first = 80, onChange, step, isAppliedOnLeave = false }: HarnessProps): ReactNode {
  const [value, setValue] = useState(first)
  const change = (next: number): void => {
    onChange?.(next)
    setValue(next)
  }
  return (
      <NumberField label="Width" value={value} onChange={change} min={5} max={200} unit="mm" isAppliedOnLeave={isAppliedOnLeave} {...(step ? { step } : {})} />
  )
}

const field = (): HTMLElement => screen.getByRole('spinbutton', { name: 'Width' })

const retype = async (text: string): Promise<void> => {
  await userEvent.clear(field())
  await userEvent.type(field(), text)
}

afterEach(cleanup)

describe('NumberField', () => {
  test('passes on what is typed, as soon as it is a possible value', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await retype('120')
    expect(onChange).toHaveBeenLastCalledWith(120)
    expect(field()).toHaveValue('120')
  })

  test('takes a decimal comma too', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await retype('12,5')
    expect(onChange).toHaveBeenLastCalledWith(12.5)
  })

  test('uses the number it goes on to show, and no hidden digits after it', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await retype('16.004')
    expect(onChange).toHaveBeenLastCalledWith(16)
    await userEvent.tab()
    expect(field()).toHaveValue('16')
  })

  test('keeps an impossible value to itself and says what is possible', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await retype('900')

    expect(onChange).not.toHaveBeenCalledWith(900)
    expect(field()).toBeInvalid()
    expect(field()).toHaveAccessibleDescription(/5.*200/)
  })

  test('goes back to the last possible value when it is left', async () => {
    render(<Harness />)
    await retype('abc')
    await userEvent.tab()
    expect(field()).toHaveValue('80')
    expect(field()).toBeValid()
  })

  test('can wait for the whole number, until it is left or Enter is pressed', async () => {
    const onChange = vi.fn()
    render(<Harness isAppliedOnLeave onChange={onChange} />)
    await retype('120')
    expect(field()).toHaveValue('120')
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.tab()
    expect(onChange).toHaveBeenCalledExactlyOnceWith(120)
    expect(field()).toHaveValue('120')

    await retype('150{Enter}')
    expect(onChange).toHaveBeenLastCalledWith(150)
    await userEvent.keyboard('{ArrowUp}')
    expect(onChange).toHaveBeenLastCalledWith(151)
    await userEvent.tab()
    expect(onChange).toHaveBeenCalledTimes(3)
  })

  test('forgets an impossible value it was waiting to pass on', async () => {
    const onChange = vi.fn()
    render(<Harness isAppliedOnLeave onChange={onChange} />)
    await retype('900{Enter}')
    await userEvent.tab()
    expect(onChange).not.toHaveBeenCalled()
    expect(field()).toHaveValue('80')
  })

  test('steps with the arrow keys, ten times as far with Shift', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    field().focus()
    await userEvent.keyboard('{ArrowUp}')
    expect(onChange).toHaveBeenLastCalledWith(81)
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')
    expect(onChange).toHaveBeenLastCalledWith(71)
  })

  test('steps no further than its limits', async () => {
    const onChange = vi.fn()
    render(<Harness first={199.5} onChange={onChange} />)
    field().focus()
    await userEvent.keyboard('{ArrowUp}')
    expect(onChange).toHaveBeenLastCalledWith(200)
  })

  test('does not pile up rounding errors', async () => {
    const onChange = vi.fn()
    render(<Harness first={10.1} step={0.1} onChange={onChange} />)
    field().focus()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(onChange).toHaveBeenLastCalledWith(10.3)
  })
})
