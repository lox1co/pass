import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";

export class StampCount {
  static readonly ZERO = new StampCount(0);
  static readonly ONE = new StampCount(1);

  private constructor(readonly value: number) {}

  static create(value: number): Result<StampCount, InvalidValue> {
    if (!Number.isSafeInteger(value) || value < 0) {
      return err(new InvalidValue("stamps", "La cantidad de sellos debe ser un entero mayor o igual a cero."));
    }
    return ok(new StampCount(value));
  }

  static rehydrate(value: number): StampCount {
    const result = StampCount.create(value);
    if (!result.ok) throw result.error;
    return result.value;
  }

  plus(other: StampCount): StampCount {
    return new StampCount(this.value + other.value);
  }

  minusOrZero(other: StampCount): StampCount {
    return new StampCount(Math.max(0, this.value - other.value));
  }

  covers(other: StampCount): boolean {
    return this.value >= other.value;
  }

  min(other: StampCount): StampCount {
    return this.covers(other) ? other : this;
  }

  get isZero(): boolean {
    return this.value === 0;
  }
}
