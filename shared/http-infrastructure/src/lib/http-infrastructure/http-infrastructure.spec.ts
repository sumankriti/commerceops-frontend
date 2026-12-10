import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpInfrastructure } from './http-infrastructure';

describe('HttpInfrastructure', () => {
  let component: HttpInfrastructure;
  let fixture: ComponentFixture<HttpInfrastructure>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HttpInfrastructure],
    }).compileComponents();

    fixture = TestBed.createComponent(HttpInfrastructure);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
