// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  LoginModal,
} from "@/features/auth/components/login-modal";

vi.mock(
  "@/features/auth/components/login-form",
  () => ({
    LoginForm: () => (
      <form aria-label="Login form">
        <label htmlFor="test-email">Email address</label>
        <input id="test-email" type="email" />
      </form>
    ),
  }),
);

const dialogPrototype = HTMLDialogElement.prototype;

const originalShowModal = Object.getOwnPropertyDescriptor(
  dialogPrototype,
  "showModal",
);

const originalClose = Object.getOwnPropertyDescriptor(
  dialogPrototype,
  "close",
);

let previousRootOverflow: string;
let previousBodyOverflow: string;

beforeEach(() => {
  previousRootOverflow =
    document.documentElement.style.overflow;

  previousBodyOverflow =
    document.body.style.overflow;

  Object.defineProperty(dialogPrototype, "showModal", {
    configurable: true,
    writable: true,
    value: vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute("open", "");
    }),
  });

  Object.defineProperty(dialogPrototype, "close", {
    configurable: true,
    writable: true,
    value: vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    }),
  });
});

afterEach(() => {
  cleanup();

  if (originalShowModal) {
    Object.defineProperty(
      dialogPrototype,
      "showModal",
      originalShowModal,
    );
  } else {
    Reflect.deleteProperty(
      dialogPrototype,
      "showModal",
    );
  }

  if (originalClose) {
    Object.defineProperty(
      dialogPrototype,
      "close",
      originalClose,
    );
  } else {
    Reflect.deleteProperty(
      dialogPrototype,
      "close",
    );
  }

  document.documentElement.style.overflow =
    previousRootOverflow;

  document.body.style.overflow =
    previousBodyOverflow;

  vi.restoreAllMocks();
});

describe("LoginModal", () => {
  it("renders the login form when opened", () => {
    render(
      <LoginModal
        open
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "Welcome back.",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("form", {
        name: "Login form",
      }),
    ).toBeInTheDocument();
  });

  it("does not mount the form when closed", () => {
    render(
      <LoginModal
        open={false}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("form", {
        name: "Login form",
        hidden: true,
      }),
    ).not.toBeInTheDocument();
  });

  it("locks document scrolling while open", () => {
    render(
      <LoginModal
        open
        onClose={vi.fn()}
      />,
    );

    expect(
      document.documentElement.style.overflow,
    ).toBe("hidden");

    expect(
      document.body.style.overflow,
    ).toBe("hidden");
  });

  it("restores document scrolling after closing", () => {
    const previousRoot =
      document.documentElement.style.overflow;

    const previousBody =
      document.body.style.overflow;

    const onClose = vi.fn();

    const { rerender } = render(
      <LoginModal
        open
        onClose={onClose}
      />,
    );

    rerender(
      <LoginModal
        open={false}
        onClose={onClose}
      />,
    );

    expect(
      document.documentElement.style.overflow,
    ).toBe(previousRoot);

    expect(
      document.body.style.overflow,
    ).toBe(previousBody);
  });

  it("requests closure when the close button is clicked", () => {
    const onClose = vi.fn();

    render(
      <LoginModal
        open
        onClose={onClose}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Close sign in",
      }),
    );

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("cleans up scroll locking when unmounted", () => {
    const previous =
      document.documentElement.style.overflow;

    const { unmount } = render(
      <LoginModal
        open
        onClose={vi.fn()}
      />,
    );

    unmount();

    expect(
      document.documentElement.style.overflow,
    ).toBe(previous);
  });
});
