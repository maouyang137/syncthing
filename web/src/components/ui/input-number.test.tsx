import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { InputNumber } from "@/components/ui/input-number"

afterEach(cleanup)

it("increments and decrements by the configured step", async () => {
  const onValueChange = vi.fn()
  render(<InputNumber aria-label="端口" min={1} max={65535} step={2} value="8384" onValueChange={onValueChange} />)
  const user = userEvent.setup()

  await user.click(screen.getByRole("button", { name: "端口增大" }))
  await user.click(screen.getByRole("button", { name: "端口减小" }))

  expect(onValueChange).toHaveBeenNthCalledWith(1, "8386")
  expect(onValueChange).toHaveBeenNthCalledWith(2, "8382")
})

it("forwards entered numeric values to the controlled owner", () => {
  const onValueChange = vi.fn()
  render(<InputNumber aria-label="端口" min={1} max={65535} value="8384" onValueChange={onValueChange} />)

  fireEvent.change(screen.getByRole("spinbutton", { name: "端口" }), { target: { value: "8385" } })

  expect(onValueChange).toHaveBeenCalledExactlyOnceWith("8385")
})

it("keeps native number constraints and disables stepping at the bounds", () => {
  render(<InputNumber aria-label="端口" min={1} max={65535} value="1" onValueChange={vi.fn()} />)

  expect(screen.getByRole("spinbutton", { name: "端口" }).getAttribute("min")).toBe("1")
  expect(screen.getByRole("spinbutton", { name: "端口" }).getAttribute("max")).toBe("65535")
  expect(screen.getByRole("button", { name: "端口减小" }).hasAttribute("disabled")).toBe(true)
  expect(screen.getByRole("button", { name: "端口增大" }).hasAttribute("disabled")).toBe(false)
})
