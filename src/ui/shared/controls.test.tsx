// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { Choice } from './Choice'
import { Slider } from './Slider'
import { Switch } from './Switch'

afterEach(cleanup)

describe('Choice', () => {
  const options = [
    { value: 'sketch', label: 'Sketch' },
    { value: 'photo', label: 'Photo' },
  ] as const

  test('is one group of options with a name', () => {
    render(<Choice legend="Kind of picture" options={options} value="photo" onChange={() => undefined} />)
    expect(screen.getByRole('group', { name: 'Kind of picture' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Photo' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Sketch' })).not.toBeChecked()
  })

  test('tells which option was picked', async () => {
    const onChange = vi.fn()
    render(<Choice legend="Kind of picture" options={options} value="photo" onChange={onChange} />)
    await userEvent.click(screen.getByText('Sketch'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('sketch')
  })

  test('keeps two groups with the same options apart', () => {
    render(
      <>
        <Choice legend="First" options={options} value="photo" onChange={() => undefined} />
        <Choice legend="Second" options={options} value="sketch" onChange={() => undefined} />
      </>,
    )
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(2)
  })
})

describe('Slider', () => {
  test('gives numbers, not text', () => {
    const onChange = vi.fn()
    render(<Slider label="Threshold" value={20} min={0} max={100} onChange={onChange} />)
    fireEvent.change(screen.getByRole('slider', { name: 'Threshold' }), { target: { value: '45' } })
    expect(onChange).toHaveBeenCalledExactlyOnceWith(45)
  })

  test('is filled up to the value', () => {
    render(<Slider label="Threshold" value={30} min={20} max={60} onChange={() => undefined} />)
    expect(screen.getByRole('slider').style.getPropertyValue('--share')).toBe('0.25')
  })

  test('is never filled past either end', () => {
    const { rerender } = render(<Slider label="Threshold" value={900} min={0} max={100} onChange={() => undefined} />)
    expect(screen.getByRole('slider').style.getPropertyValue('--share')).toBe('1')
    rerender(<Slider label="Threshold" value={5} min={0} max={0} onChange={() => undefined} />)
    expect(screen.getByRole('slider').style.getPropertyValue('--share')).toBe('0')
  })

  test('says its value in words', () => {
    render(<Slider label="Press" value={2} min={0} max={2} valueText="2.0 mm" onChange={() => undefined} />)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '2.0 mm')
  })
})

describe('Switch', () => {
  test('is a switch that tells its new state', async () => {
    const onChange = vi.fn()
    render(<Switch label="Moves in the air" isOn onChange={onChange} />)
    const control = screen.getByRole('switch', { name: 'Moves in the air' })
    expect(control).toBeChecked()

    await userEvent.click(control)

    expect(onChange).toHaveBeenCalledExactlyOnceWith(false)
  })

  test('does nothing while it is off limits', async () => {
    const onChange = vi.fn()
    render(<Switch label="Moves in the air" isOn={false} isDisabled onChange={onChange} />)
    await userEvent.click(screen.getByText('Moves in the air'))
    expect(onChange).not.toHaveBeenCalled()
  })
})
