// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  render,
  screen,
  cleanup,
  fireEvent,
  waitFor,
} from "@testing-library/react";

import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  LoginForm,
} from "@/features/auth/components/login-form";

import {
  login,
} from "@/services/auth-service";

import {
  ApiError,
} from "@/services/api-client";

vi.mock("@/services/auth-service", () => ({
  login: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("LoginForm", () => {
  it("renders accessible credential inputs", () => {
    render(<LoginForm />);

    expect(
      screen.getByLabelText("Email address"),
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Password", {
        exact: true,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    ).toBeInTheDocument();
  });

  it("hides the password by default", () => {
    render(<LoginForm />);

    expect(
      screen.getByLabelText("Password", {
        exact: true,
      }),
    ).toHaveAttribute("type", "password");
  });

  it("toggles password visibility", () => {
    render(<LoginForm />);

    const password = screen.getByLabelText(
      "Password",
      { exact: true },
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Show password",
      }),
    );

    expect(password).toHaveAttribute(
      "type",
      "text",
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Hide password",
      }),
    );

    expect(password).toHaveAttribute(
      "type",
      "password",
    );
  });

  it("submits credentials and handles invalid login", async () => {
    vi.mocked(login).mockRejectedValue(
      new ApiError(
        401,
        "Incorrect email or password.",
      ),
    );

    render(<LoginForm />);

    fireEvent.change(
      screen.getByLabelText("Email address"),
      {
        target: {
          value: "analyst@example.com",
        },
      },
    );

    fireEvent.change(
      screen.getByLabelText("Password", {
        exact: true,
      }),
      {
        target: {
          value: "InvalidPassword!",
        },
      },
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        email: "analyst@example.com",
        password: "InvalidPassword!",
      });
    });

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Incorrect email or password.",
    );

    expect(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    ).toBeEnabled();
  });

  it("disables submission while login is pending", async () => {
    vi.mocked(login).mockImplementation(
      () => new Promise(() => {}),
    );

    render(<LoginForm />);

    fireEvent.change(
      screen.getByLabelText("Email address"),
      {
        target: {
          value: "analyst@example.com",
        },
      },
    );

    fireEvent.change(
      screen.getByLabelText("Password", {
        exact: true,
      }),
      {
        target: {
          value: "Password123!",
        },
      },
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    expect(
      await screen.findByRole("button", {
        name: "Signing in...",
      }),
    ).toBeDisabled();
  });
});
