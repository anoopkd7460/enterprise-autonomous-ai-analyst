from pydantic import BaseModel, Field


class DatasetProfileSummary(BaseModel):

    rows: int = Field(ge=0)

    columns: int = Field(ge=0)

    numeric_columns: int = Field(ge=0)

    categorical_columns: int = Field(ge=0)

    missing_values: int = Field(ge=0)

    missing_percentage: float = Field(
        ge=0,
        le=100,
    )

    duplicate_rows: int = Field(ge=0)

    completely_empty_columns: int = Field(ge=0)


class ColumnProfile(BaseModel):

    name: str

    dtype: str

    category: str

    non_null_count: int = Field(ge=0)

    missing_count: int = Field(ge=0)

    missing_percentage: float = Field(
        ge=0,
        le=100,
    )

    unique_count: int = Field(ge=0)


class NumericColumnSummary(BaseModel):

    column: str

    count: int = Field(ge=0)

    mean: float | None = None

    median: float | None = None

    standard_deviation: float | None = None

    minimum: float | None = None

    maximum: float | None = None

    q1: float | None = None

    q3: float | None = None


class CategoryFrequency(BaseModel):

    value: str

    count: int = Field(ge=0)

    percentage: float = Field(
        ge=0,
        le=100,
    )


class CategoricalColumnSummary(BaseModel):

    column: str

    unique_count: int = Field(ge=0)

    top_values: list[CategoryFrequency]


class DatasetPreview(BaseModel):

    columns: list[str]

    records: list[
        list[str | int | float | bool | None]
    ]

    preview_rows: int = Field(ge=0)

    truncated: bool


class DatasetProfileResponse(BaseModel):

    filename: str

    file_size_bytes: int = Field(ge=0)

    summary: DatasetProfileSummary

    column_profiles: list[ColumnProfile]

    numeric_summary: list[NumericColumnSummary]

    categorical_summary: list[
        CategoricalColumnSummary
    ]

    preview: DatasetPreview

    warnings: list[str]